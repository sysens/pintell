import { z } from 'zod';

import { parseHtml, textOf } from '../html/dom.js';

/** The labelled fields of one ECEPP notice page. The schema doubles as the raw-payload JSON shape. */
export const ebrdDetailSchema = z.object({
  projectName: z.string(),
  projectId: z.string(),
  country: z.string(),
  clientName: z.string(),
  eceppId: z.string(),
  exerciseName: z.string(),
  description: z.string(),
  typeOfProcurement: z.string(),
  method: z.string(),
  sector: z.string(),
  noticeType: z.string(),
  publicationDate: z.string(),
  closingDate: z.string(),
  contactName: z.string(),
  contactEmail: z.string(),
  /** The notice's "respond" link, where tender documents are downloaded after sign-in. */
  respondUrl: z.string(),
});
export type EbrdDetail = z.infer<typeof ebrdDetailSchema>;

/** Page labels, in print order. Each renders as `Label: value`; the value runs to the next label. */
const LABELS = [
  ['projectName', 'Project Name'],
  ['projectId', 'EBRD Project ID'],
  ['country', 'Country'],
  ['clientName', 'Client Name'],
  ['eceppId', 'ECEPP ID'],
  ['exerciseName', 'Procurement Exercise Name'],
  ['description', 'Procurement Exercise Description'],
  ['typeOfProcurement', 'Type of Procurement'],
  ['method', 'Procurement Method'],
  ['sector', 'Business Sector'],
  ['noticeType', 'Notice Type'],
  ['publicationDate', 'Publication Date'],
  ['issueDate', 'Issue Date'],
  ['closingDate', 'Closing Date'],
] as const;
type LabelKey = (typeof LABELS)[number][0];

const EMAIL = /Email:\s*(\S+@\S+)/u;
const RESPOND_URL = /https?:\/\/ecepp\.ebrd\.com\/respond\/\w+/u;
const CONTACT = /Contact(?:\s+Name)?:\s*(.+?)(?:\s{2,}|\s+(?:Email|Telephone|Address):)/u;
/**
 * The closing value runs on into the "Opportunity Status …" prose after it.
 * The deadline itself comes from the listing's sort key; this copy is trimmed
 * to the date-time it starts with.
 */
const DATE_TIME = /\d{2}\/\d{2}\/\d{4}\s+\d{2}:\d{2}/u;

/**
 * Reads a notice page's labelled fields by slicing its flattened text between
 * one label and the next. Labels, not layout: the page nests them in tables
 * whose structure changes more often than the wording does.
 */
export function parseEbrdDetail(html: string): EbrdDetail {
  const page = parseHtml(html);
  const text = textOf(page.$.root()[0]);
  const positions = LABELS.map(([key, label]) => ({ key, label, at: text.indexOf(`${label}:`) }))
    .filter((entry) => entry.at !== -1)
    .sort((left, right) => left.at - right.at);
  const raw = new Map<LabelKey, string>();
  positions.forEach((entry, index) => {
    const end = positions[index + 1]?.at ?? text.length;
    raw.set(entry.key, text.slice(entry.at + entry.label.length + 1, end).trim());
  });
  const value = (key: LabelKey): string => raw.get(key) ?? '';
  const closing = value('closingDate');

  page.$('script, style').remove();
  return {
    projectName: value('projectName'),
    projectId: value('projectId'),
    country: value('country'),
    clientName: value('clientName'),
    eceppId: value('eceppId'),
    exerciseName: value('exerciseName'),
    description: value('description'),
    typeOfProcurement: value('typeOfProcurement'),
    method: value('method'),
    sector: value('sector'),
    noticeType: value('noticeType'),
    publicationDate: value('publicationDate'),
    closingDate: DATE_TIME.exec(closing)?.[0] ?? closing,
    contactName: CONTACT.exec(text)?.[1]?.trim() ?? '',
    contactEmail: EMAIL.exec(text)?.[1] ?? '',
    respondUrl: RESPOND_URL.exec(page.$.html())?.[0] ?? '',
  };
}

/** A notice page states at least its country or its exercise name; anything else is another page. */
export function isEbrdNoticePage(detail: EbrdDetail): boolean {
  return detail.country !== '' || detail.exerciseName !== '';
}
