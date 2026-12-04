import type { NoticeEstimate, PanelCase } from '@pintell/domain/radar';
import { decodeEntities } from '@pintell/domain/text';
import { z } from 'zod';

const TIMEOUT_MS = 60_000;
const MAX_BYTES = 8 * 1024 * 1024;

/** One fixed, trusted host per call: plain fetch with a deadline and a size cap. */
async function readText(
  url: string,
  signal: AbortSignal,
  accept: string,
  userAgent: string,
): Promise<string> {
  const response = await fetch(url, {
    headers: { accept, 'user-agent': userAgent },
    signal: AbortSignal.any([signal, AbortSignal.timeout(TIMEOUT_MS)]),
  });
  if (!response.ok) {
    throw new Error(`${new URL(url).host} answered ${String(response.status)}`);
  }
  const body = await response.text();
  if (body.length > MAX_BYTES) {
    throw new Error(`${new URL(url).host} sent more than the size cap`);
  }
  return body;
}

const estimatesSchema = z.object({
  procnotices: z
    .array(
      z.object({
        id: z.string(),
        bid_estimate_amount: z.string().optional(),
        bid_currency_code: z.string().optional(),
      }),
    )
    .default([]),
});

const panelSettingsSchema = z.object({
  extractCases: z.record(z.string(), z.string()),
  cases_fiscal_years: z.record(z.string(), z.array(z.string())).default({}),
  processingHistory_data: z
    .record(z.string(), z.union([z.number(), z.record(z.string(), z.array(z.string()))]))
    .default({}),
});

/** Later stages first: a case investigated was also registered. */
const STAGES = ['Investigations Undertaken', 'Investigations Recommended', 'Registered'];

function titleKey(title: string): string {
  return title
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

/**
 * Each case's country from the Panel's case list (`panel-cases`), a table of
 * case number, title, country and date: the data page gives only a region.
 * Keyed by the title, which both pages print alike (195 of 197 cases,
 * December 2026: the rest are a duplicate and a test node).
 */
export function parsePanelCountries(html: string): Map<string, string> {
  const countries = new Map<string, string>();
  const body = /<tbody>([\s\S]*?)<\/tbody>/.exec(html)?.[1] ?? '';
  for (const [, row = ''] of body.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)) {
    const title = /<a [^>]*>([\s\S]*?)<\/a>/.exec(row)?.[1];
    const country = /field-case-country">([\s\S]*?)<\/td>/.exec(row)?.[1];
    const text = (value: string) => decodeEntities(value.replace(/<[^>]+>/g, '')).trim();
    if (title !== undefined && country !== undefined && text(country) !== '') {
      countries.set(titleKey(text(title)), text(country));
    }
  }
  if (countries.size === 0) {
    throw new Error('the Inspection Panel case list has no rows');
  }
  return countries;
}

/**
 * Builds the case list from the Panel's data page, whose Drupal settings JSON
 * carries every case's title (with the project ids it names), fiscal year
 * and processing stage, and its case list's countries (`parsePanelCountries`).
 * Verified on the live pages, December 2026.
 */
export function parsePanelPage(html: string, countries: ReadonlyMap<string, string>): PanelCase[] {
  const match =
    /<script type="application\/json" data-drupal-selector="drupal-settings-json">([\s\S]*?)<\/script>/.exec(
      html,
    );
  if (match?.[1] === undefined) {
    throw new Error('the Inspection Panel data page has no settings JSON');
  }
  const settings = panelSettingsSchema.parse(JSON.parse(match[1]));
  const yearOf = new Map<string, number>();
  for (const [year, ids] of Object.entries(settings.cases_fiscal_years)) {
    ids.forEach((id) => yearOf.set(id, Number(year)));
  }
  const stageOf = new Map<string, string>();
  for (const value of Object.values(settings.processingHistory_data)) {
    if (typeof value === 'number') {
      continue;
    }
    for (const stage of STAGES) {
      for (const id of value[stage] ?? []) {
        const known = stageOf.get(id);
        if (known === undefined || STAGES.indexOf(stage) < STAGES.indexOf(known)) {
          stageOf.set(id, stage);
        }
      }
    }
  }
  return Object.entries(settings.extractCases).map(([id, title]) => ({
    id,
    title: title.trim(),
    country: countries.get(titleKey(title)) ?? null,
    year: yearOf.get(id) ?? null,
    stage: stageOf.get(id) ?? 'Request received',
    url: `https://www.inspectionpanel.org/node/${id}`,
    projectIds: [...new Set([...title.matchAll(/\bP\d{6}\b/g)].map((found) => found[0]))],
  }));
}

export const PANEL_DATA_URL = 'https://www.inspectionpanel.org/panel-cases/data';
export const PANEL_LIST_URL = 'https://www.inspectionpanel.org/panel-cases?items_per_page=All';

/** The World Bank sources the radar reads itself (the feed does not carry them). */
export abstract class RadarSources {
  abstract estimates(
    projectId: string,
    signal: AbortSignal,
  ): Promise<(NoticeEstimate & { noticeId: string })[]>;
  abstract panelCases(signal: AbortSignal): Promise<PanelCase[]>;
}

export class HttpRadarSources extends RadarSources {
  constructor(private readonly userAgent: string) {
    super();
  }

  /** `bid_estimate_amount` of every notice of the project, one API call. */
  async estimates(
    projectId: string,
    signal: AbortSignal,
  ): Promise<(NoticeEstimate & { noticeId: string })[]> {
    const url = `https://search.worldbank.org/api/v2/procnotices?format=json&fl=id,bid_estimate_amount,bid_currency_code&rows=1000&project_id=${encodeURIComponent(projectId)}`;
    const body = estimatesSchema.parse(
      JSON.parse(await readText(url, signal, 'application/json', this.userAgent)),
    );
    return body.procnotices.flatMap((row) => {
      const amount = Number((row.bid_estimate_amount ?? '').replace(/,/g, ''));
      const currency = (row.bid_currency_code ?? '').trim().toUpperCase();
      return Number.isFinite(amount) && amount > 0 && /^[A-Z]{3}$/.test(currency)
        ? [{ noticeId: row.id, amount, currency }]
        : [];
    });
  }

  async panelCases(signal: AbortSignal): Promise<PanelCase[]> {
    const [data, list] = await Promise.all([
      readText(PANEL_DATA_URL, signal, 'text/html', this.userAgent),
      readText(PANEL_LIST_URL, signal, 'text/html', this.userAgent),
    ]);
    return parsePanelPage(data, parsePanelCountries(list));
  }
}
