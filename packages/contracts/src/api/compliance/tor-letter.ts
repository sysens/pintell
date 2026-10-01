import { z } from 'zod';

import { localeSchema } from '../../enums/platform.js';
import { streamErrorSchema } from '../common.js';

/** `POST /v1/tenders/:id/tor-request-letter` — answered with an SSE stream. */
export const torLetterBodySchema = z.object({
  /** Language of the letter (not necessarily the UI's). */
  locale: localeSchema,
  recipientName: z.string().trim().min(1).max(200).optional(),
  /** Anything the vendor wants the letter to mention. */
  notes: z.string().trim().min(1).max(2000).optional(),
});
export type TorLetterBody = z.infer<typeof torLetterBodySchema>;

/** The finished letter, addressed from the notice's contacts. */
export const torLetterSchema = z.object({
  locale: localeSchema,
  subject: z.string().min(1),
  body: z.string().min(1),
  recipient: z.object({
    name: z.string().nullable(),
    organization: z.string().nullable(),
    email: z.string().max(320).nullable(),
  }),
});
export type TorLetter = z.infer<typeof torLetterSchema>;

/**
 * Events of the letter stream, in order: any number of `draft` (text to
 * append), then exactly one terminal `letter` or `error`.
 */
export const torLetterStreamEventSchema = z.discriminatedUnion('event', [
  z.object({ event: z.literal('draft'), data: z.object({ delta: z.string() }) }),
  z.object({ event: z.literal('letter'), data: torLetterSchema }),
  z.object({ event: z.literal('error'), data: streamErrorSchema }),
]);
export type TorLetterStreamEvent = z.infer<typeof torLetterStreamEventSchema>;
export type TorLetterStreamEventName = TorLetterStreamEvent['event'];

export const TOR_LETTER_STREAM_EVENTS: readonly TorLetterStreamEventName[] = [
  'draft',
  'letter',
  'error',
];
/** After one of these the server closes the stream. */
export const TOR_LETTER_TERMINAL_EVENTS: readonly TorLetterStreamEventName[] = ['letter', 'error'];
