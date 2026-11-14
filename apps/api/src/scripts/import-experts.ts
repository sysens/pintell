import { readFileSync } from 'node:fs';

import { ensureError } from '@pintell/contracts';
import { createDatabase } from '@pintell/db';
import { expertCategories, experts, expertTypes, terms } from '@pintell/db/schema';
import { isNotNull } from 'drizzle-orm';
import { z } from 'zod';

import {
  type ImportSkip,
  planRow,
  sourceKey,
  type Taken,
  termId,
} from '../modules/console/experts/import/import-rows.js';
import {
  ensureTerms,
  type KnownTerm,
  writeExpert,
} from '../modules/console/experts/import/import-writer.js';

// Bulk import of expert profiles into the directory (legacy L-80):
//
//   bun --env-file=.env apps/api/src/scripts/import-experts.ts <rows.json> [--apply]
//
// `rows.json` is an array of rows in the shape of `expertImportRowSchema`
// (import-rows.ts). Without `--apply` nothing is written: the run only reports
// what it would do. A row is skipped when the directory already holds its
// source id, its name key or its LinkedIn profile, so the same file can be
// run again. Each expert is written in its own transaction with its terms.
//
// The file holds personal data: keep it out of the repository. An imported
// profile is visible to every confirmed organization at once (the directory
// has no draft state) and is marked by `experts.source`, so
// `delete from experts where source = '<source>'` takes an import back.
// Member reads are cached for five minutes (Redis tag `experts`).

const [file, ...flags] = process.argv.slice(2);
const apply = flags.includes('--apply');

async function main(path: string): Promise<void> {
  const url = z.string().min(1).parse(process.env.DATABASE_URL);
  const input = z.array(z.looseObject({})).parse(JSON.parse(readFileSync(path, 'utf8')));
  const handle = createDatabase({ url, maxConnections: 2, applicationName: 'import-experts' });
  try {
    const { db } = handle;
    const categories = new Map(
      (
        await db
          .select({ id: expertCategories.id, slug: expertCategories.slug })
          .from(expertCategories)
          .where(isNotNull(expertCategories.slug))
      ).map((category) => [category.slug, category.id]),
    );
    const roles = await db
      .select({
        slug: expertTypes.slug,
        nameEn: expertTypes.nameEn,
        nameUz: expertTypes.nameUz,
        nameRu: expertTypes.nameRu,
      })
      .from(expertTypes)
      .where(isNotNull(expertTypes.parentSlug));
    const taxonomy = new Set(roles.map((role) => role.slug));
    const existing = await db
      .select({
        identityKey: experts.identityKey,
        linkedinUrl: experts.linkedinUrl,
        source: experts.source,
        sourceRef: experts.sourceRef,
      })
      .from(experts);
    const taken: Taken = {
      names: new Set(existing.map((row) => row.identityKey)),
      linkedin: new Set(
        existing.flatMap((row) => (row.linkedinUrl === null ? [] : [row.linkedinUrl])),
      ),
      sources: new Set(
        existing.flatMap((row) =>
          row.source === null || row.sourceRef === null
            ? []
            : [sourceKey(row.source, row.sourceRef)],
        ),
      ),
    };
    const known = new Map<string, KnownTerm>(
      (
        await db
          .select({
            id: terms.id,
            kind: terms.kind,
            key: terms.normalizedName,
            roleSlug: terms.roleSlug,
          })
          .from(terms)
      ).map((term) => [termId(term.kind, term.key), { id: term.id, roleSlug: term.roleSlug }]),
    );

    const skipped = new Map<ImportSkip, number>();
    let imported = 0;
    let termsCreated = 0;
    const termsNeeded = new Set<string>();
    for (const raw of input) {
      const outcome = planRow(raw, categories, taken);
      if (!outcome.ok) {
        skipped.set(outcome.skip, (skipped.get(outcome.skip) ?? 0) + 1);
        continue;
      }
      const { planned } = outcome;
      for (const term of planned.terms) {
        if (!known.has(termId(term.kind, term.key))) {
          termsNeeded.add(termId(term.kind, term.key));
        }
      }
      if (apply) {
        termsCreated += await db.transaction(async (tx) => {
          const created = await ensureTerms(tx, planned.terms, known, roles);
          await writeExpert(tx, planned, known, taxonomy);
          return created;
        });
      }
      imported += 1;
    }
    const verb = apply ? 'imported' : 'would import';
    process.stdout.write(`${String(input.length)} rows read; ${verb} ${String(imported)}.\n`);
    for (const [reason, count] of [...skipped].sort()) {
      process.stdout.write(`  skipped ${String(count)}: ${reason}\n`);
    }
    process.stdout.write(
      apply
        ? `${String(termsCreated)} vocabulary terms created.\n`
        : `${String(termsNeeded.size)} vocabulary terms would be created. Run again with --apply to write.\n`,
    );
  } finally {
    await handle.close();
  }
}

if (file === undefined) {
  process.stderr.write('Usage: import-experts.ts <rows.json> [--apply]\n');
  process.exitCode = 2;
} else {
  try {
    await main(file);
  } catch (caught) {
    process.stderr.write(`Import failed: ${ensureError(caught).message}\n`);
    process.exitCode = 1;
  }
}
