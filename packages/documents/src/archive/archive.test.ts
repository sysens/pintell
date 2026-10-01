import sevenZipModule from '7z-wasm';
import { describe, expect, it } from 'vitest';

import { expandArchive } from './expand.js';
import { archiveFormat } from './sniff.js';
import { type ArchiveOutcome, DEFAULT_ARCHIVE_LIMITS } from './types.js';

const PDF = '%PDF-1.4 section six';

/** An archive of `files` written by 7-Zip itself, so no binary fixture is kept. */
async function build(
  type: 'zip' | '7z',
  files: Readonly<Record<string, string>>,
  switches: readonly string[] = [],
): Promise<Uint8Array> {
  const zip = await sevenZipModule.default({ print: () => undefined, printErr: () => undefined });
  zip.FS.mkdir('/src');
  const folders = new Set<string>();
  for (const [path, content] of Object.entries(files)) {
    const parts = path.split('/');
    for (let depth = 1; depth < parts.length; depth += 1) {
      const folder = `/src/${parts.slice(0, depth).join('/')}`;
      if (!folders.has(folder)) {
        zip.FS.mkdir(folder);
        folders.add(folder);
      }
    }
    zip.FS.writeFile(`/src/${path}`, content);
  }
  zip.FS.chdir('/src');
  // 7-Zip names an archive without an extension after its type.
  zip.callMain(['a', `-t${type}`, '-bso0', '-bsp0', ...switches, `/built.${type}`, '.']);
  return zip.FS.readFile(`/built.${type}`);
}

function expanded(outcome: ArchiveOutcome) {
  if (outcome.kind !== 'expanded') {
    throw new Error(`expected an expanded archive, got ${outcome.kind}: ${outcome.detail}`);
  }
  return outcome;
}

const TENDER_FILES = {
  'Section VI/VI-1 Technical Specification [rev 2].pdf': PDF,
  'Section VI/Bill of Quantities.xlsx': 'not really a workbook',
  'Section VI/Drawings/D-01.dwg': 'a drawing',
  'Section VI/Annexes.zip': 'a nested archive',
  '__MACOSX/Section VI/._VI-1 Technical Specification [rev 2].pdf': 'resource fork',
  'readme.txt': 'read me first',
};

describe('expandArchive', () => {
  it.each(['zip', '7z'] as const)(
    'takes the documents out of a %s, in path order',
    async (type) => {
      const outcome = expanded(await expandArchive(await build(type, TENDER_FILES)));
      expect(outcome.format).toBe(type);
      expect(outcome.members.map((member) => member.path)).toEqual([
        'readme.txt',
        'Section VI/Bill of Quantities.xlsx',
        'Section VI/VI-1 Technical Specification [rev 2].pdf',
      ]);
      const spec = outcome.members.find((member) => member.path.endsWith('.pdf'));
      expect(new TextDecoder().decode(spec?.bytes)).toBe(PDF);
      expect(outcome.skipped).toEqual([
        { path: 'Section VI/Annexes.zip', reason: 'nested_archive' },
        { path: 'Section VI/Drawings/D-01.dwg', reason: 'not_a_document' },
      ]);
    },
  );

  it('keeps to the ceilings, judged on the listing before anything is inflated', async () => {
    const bytes = await build('zip', { 'a.pdf': PDF, 'b.pdf': PDF, 'c.pdf': `${PDF} and more` });
    const outcome = expanded(
      await expandArchive(bytes, {
        limits: { ...DEFAULT_ARCHIVE_LIMITS, maxMembers: 1, maxMemberBytes: PDF.length },
      }),
    );
    expect(outcome.members.map((member) => member.path)).toEqual(['a.pdf']);
    expect(outcome.skipped).toEqual([
      { path: 'b.pdf', reason: 'over_limit' },
      { path: 'c.pdf', reason: 'too_large' },
    ]);
  });

  it('leaves encrypted entries in a zip whose listing is open', async () => {
    const bytes = await build('zip', { 'secret.pdf': PDF }, ['-psecret']);
    expect(expanded(await expandArchive(bytes)).skipped).toEqual([
      { path: 'secret.pdf', reason: 'encrypted' },
    ]);
  });

  it('fails a 7z whose very listing is encrypted, without waiting for a password', async () => {
    const bytes = await build('7z', { 'secret.pdf': PDF }, ['-psecret', '-mhe=on']);
    const outcome = await expandArchive(bytes);
    expect(outcome).toMatchObject({ kind: 'failed', reason: 'malformed' });
    expect(outcome.kind === 'failed' ? outcome.detail : '').toMatch(/damaged or encrypted/);
  });

  it('fails what only looks like an archive, and what is none', async () => {
    const rar = new Uint8Array([0x52, 0x61, 0x72, 0x21, 0x1a, 0x07, 0x00, 1, 2, 3]);
    await expect(expandArchive(rar)).resolves.toMatchObject({
      kind: 'failed',
      reason: 'malformed',
    });
    const pdf = new TextEncoder().encode(PDF);
    await expect(expandArchive(pdf)).resolves.toMatchObject({
      kind: 'failed',
      reason: 'not_an_archive',
    });
  });

  it('turns a thread that never answers into a failure', async () => {
    const script = new URL(
      `data:text/javascript,${encodeURIComponent('setInterval(() => {}, 1000);')}`,
    );
    const outcome = await expandArchive(new Uint8Array([0x50, 0x4b, 3, 4]), {
      isolate: true,
      script,
      timeoutMs: 200,
    });
    expect(outcome).toMatchObject({ kind: 'failed', reason: 'malformed' });
  });
});

describe('archiveFormat', () => {
  it('tells an archive from a document, a DOCX being a zip too', async () => {
    const docx = await build('zip', {
      '[Content_Types].xml': '<Types/>',
      'word/document.xml': '<w:document/>',
    });
    expect(archiveFormat(docx)).toBeNull();
    expect(archiveFormat(await build('zip', { 'a.pdf': PDF }))).toBe('zip');
    expect(archiveFormat(await build('7z', { 'a.pdf': PDF }))).toBe('7z');
    expect(archiveFormat(new Uint8Array([0x52, 0x61, 0x72, 0x21, 0x1a, 0x07, 0x01, 0x00]))).toBe(
      'rar',
    );
    expect(archiveFormat(new TextEncoder().encode(PDF))).toBeNull();
  });
});
