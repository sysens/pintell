import { jsonValueSchema } from '@pintell/contracts';
import { z } from 'zod';

const scalar = z.union([z.string(), z.number(), z.boolean(), z.null()]);

/**
 * One upstream field. Always a string in practice, but the legacy client
 * accepted numbers and lists too (a list is joined with spaces), so the schema
 * does as well. A nested object in any of these fields fails the row.
 */
const field = z.union([scalar, z.array(scalar)]).optional();

/**
 * The fields of a procnotices record that are read. Loose: every other key is
 * kept, because the whole record is the audited raw payload and its hash.
 */
export const worldBankNoticeSchema = z.looseObject({
  id: field,
  notice_type: field,
  notice_status: field,
  notice_lang_name: field,
  noticedate: field,
  submission_date: field,
  submission_deadline_date: field,
  submission_deadline_time: field,
  project_ctry_name: field,
  project_id: field,
  project_name: field,
  bid_reference_no: field,
  bid_description: field,
  procurement_group: field,
  procurement_method_code: field,
  procurement_method_name: field,
  contact_name: field,
  contact_organization: field,
  contact_email: field,
  contact_phone_no: field,
  contact_address: field,
  contact_ctry_name: field,
  contact_web_url: field,
  notice_text: field,
});
export type WorldBankNoticePayload = z.infer<typeof worldBankNoticeSchema>;

/**
 * The response envelope. Records are validated one by one afterwards, so one
 * malformed record costs that record, not its page.
 */
export const procnoticesResponseSchema = z.object({
  procnotices: z.array(jsonValueSchema).optional(),
  total: z.union([z.string(), z.number()]).optional(),
  /** Out-of-range offsets and bad parameters come back as 200 with `{"error": …}`. */
  error: jsonValueSchema.optional(),
});
