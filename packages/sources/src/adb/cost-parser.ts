import { z } from 'zod';

import { type HtmlDocument, textChunks, textOf } from '../html/dom.js';
import { idText, indexedRows } from './oa-fields.js';

const costItemSchema = z.object({
  label: z.string(),
  description: z.string(),
  /** As printed (`109,868`). */
  amount: z.string(),
  /** Null in the individual-consultant table, which does not split the two. */
  competitive: z.boolean().nullable(),
});

/** The Cost Estimate tab. The schema doubles as the raw-payload shape. */
export const csrnCostSchema = z.object({
  /** The currency the amount column is headed in (`Amount in USD`). */
  currency: z.string(),
  items: z.array(costItemSchema),
  competitiveSubtotal: z.string(),
  nonCompetitiveSubtotal: z.string(),
  total: z.string(),
});
export type CsrnCost = z.infer<typeof csrnCostSchema>;
export type CsrnCostItem = z.infer<typeof costItemSchema>;

/**
 * The item tables by element id: a firm assignment splits competitive items
 * (remuneration and expenses) from non-competitive ones (provisional sums,
 * contingency); an individual one lists them in one table.
 */
const TABLES = [
  { table: 'cost_firm_tbl1', label: 'mstCompItems', amount: 'tot_usd_firm1', competitive: true },
  {
    table: 'cost_firm_tbl2',
    label: 'mstNonCompItems',
    amount: 'tot_usd_firm2',
    competitive: false,
  },
  { table: 'cost_indv_tbl', label: 'mstCostItems', amount: 'tot_usd_indv', competitive: null },
] as const;

const HEADER_CURRENCY = /\bin\s+([A-Z]{3})\b/u;

/** Parses the Cost Estimate tab, or null when the page carries no cost table. */
export function parseCsrnCost(page: HtmlDocument): CsrnCost | null {
  const { $ } = page;
  const items = TABLES.flatMap(({ table, label, amount, competitive }) =>
    indexedRows(page, `${table}:${label}`, 50, (index) => {
      const cell = page.byId(`${table}:${label}:${index}`);
      // "Remuneration and Other Expenses<br><span>All activities and inputs…</span>"
      const note = $(cell).find('span').first()[0];
      return {
        label: textChunks(cell)[0] ?? '',
        description: textOf(note),
        amount: idText(page, `${table}:${amount}:${index}`),
        competitive,
      };
    }),
  ).filter((item) => item.label !== '');
  if (items.length === 0) {
    return null;
  }
  const header = firstText(page, ['cCompTotalUsd', 'cAmtInUsd', 'cNonCompTotalUsd']);
  const individualTotal = idText(page, 'cost_indv_tbl_tot_usd_indv_totalCell');
  return {
    currency: HEADER_CURRENCY.exec(header)?.[1] ?? '',
    items,
    competitiveSubtotal: idText(page, 'cost_firm_tbl1_tot_usd_firm1_totalCell'),
    nonCompetitiveSubtotal: idText(page, 'cost_firm_tbl2_tot_usd_firm2_totalCell'),
    total: individualTotal === '' ? idText(page, 'amt_gtotal') : individualTotal,
  };
}

function firstText(page: HtmlDocument, ids: readonly string[]): string {
  for (const id of ids) {
    const text = idText(page, id);
    if (text !== '') {
      return text;
    }
  }
  return '';
}
