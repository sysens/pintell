import { z } from 'zod';

import { idSchema } from '../common.js';

const offsetSchema = z.number().int().nonnegative();
const pointSchema = z.number().nonnegative();

/**
 * A rectangle on a PDF page in PDF points, origin at the top left (the
 * browser's convention). The one coordinate flip in the system stays on the server.
 */
export const pdfBoxSchema = z.object({
  x0: pointSchema,
  top: pointSchema,
  x1: pointSchema,
  bottom: pointSchema,
});
export type PdfBox = z.infer<typeof pdfBoxSchema>;

export const pdfPageSchema = z.object({
  page: z.number().int().min(1),
  width: z.number().positive(),
  height: z.number().positive(),
});
export type PdfPage = z.infer<typeof pdfPageSchema>;

/** One indexed line of a PDF and the rectangle it occupies. */
export const pdfSpanSchema = pdfBoxSchema.extend({
  spanId: z.string().min(1).max(64),
  page: z.number().int().min(1),
  text: z.string(),
});
export type PdfSpan = z.infer<typeof pdfSpanSchema>;

/** The lines a requirement's evidence quote was found on, by exact match. */
export const pdfHighlightSchema = z.object({
  requirementId: idSchema,
  spanIds: z.array(z.string().min(1).max(64)).min(1),
  quote: z.string(),
});
export type PdfHighlight = z.infer<typeof pdfHighlightSchema>;

/** Block tags the text viewer renders; the source's own structure, not a guess. */
export const SOURCE_BLOCK_TAGS = ['p', 'h3', 'h4', 'li', 'blockquote'] as const;
export const sourceBlockTagSchema = z.enum(SOURCE_BLOCK_TAGS);
export type SourceBlockTag = z.infer<typeof sourceBlockTagSchema>;

/**
 * A paragraph located inside the canonical `text` (half-open `[start, end)`).
 * Blocks and highlights index the same string, so a paragraph boundary and a
 * highlight can never disagree.
 */
export const textBlockSchema = z.object({
  tag: sourceBlockTagSchema,
  start: offsetSchema,
  end: offsetSchema,
});
export type TextBlock = z.infer<typeof textBlockSchema>;

/** Where one requirement's quote sits in the canonical text (half-open). */
export const textRangeSchema = z.object({
  requirementId: idSchema,
  start: offsetSchema,
  end: offsetSchema,
});
export type TextRange = z.infer<typeof textRangeSchema>;

/** Why a document is shown as text rather than as a PDF with line geometry. */
export const PDF_UNAVAILABLE_REASONS = ['not_a_pdf', 'no_text_layer', 'not_indexed'] as const;
export const pdfUnavailableReasonSchema = z.enum(PDF_UNAVAILABLE_REASONS);
export type PdfUnavailableReason = z.infer<typeof pdfUnavailableReasonSchema>;

/** `GET /v1/tenders/:id/source?documentId=` — omit `documentId` for the best available source. */
export const sourceViewerQuerySchema = z.object({
  documentId: idSchema.optional(),
});
export type SourceViewerQuery = z.infer<typeof sourceViewerQuerySchema>;

/**
 * The text requirements were read from, and where each quote sits in it. A
 * requirement missing from `highlights`/`ranges` is one whose quote could not
 * be located: a normal state (the quote is still verified and shown), never an error.
 */
export const sourceViewerSchema = z.discriminatedUnion('mode', [
  z.object({
    mode: z.literal('pdf'),
    documentId: idSchema,
    title: z.string().nullable(),
    pages: z.array(pdfPageSchema),
    spans: z.array(pdfSpanSchema),
    highlights: z.array(pdfHighlightSchema),
  }),
  z.object({
    mode: z.literal('text'),
    /** Null when the source is the notice body itself. */
    documentId: idSchema.nullable(),
    title: z.string().nullable(),
    text: z.string(),
    blocks: z.array(textBlockSchema),
    ranges: z.array(textRangeSchema),
    /** Set when the source is a document that could not be shown as a PDF. */
    pdfUnavailableReason: pdfUnavailableReasonSchema.nullable(),
  }),
]);
export type SourceViewerPayload = z.infer<typeof sourceViewerSchema>;
