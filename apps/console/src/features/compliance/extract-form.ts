import type { ExtractActionInput } from '@pintell/api-client';
import { extractActionBodySchema, type ExtractionLayer } from '@pintell/contracts';

export type ExtractField = 'noticeId' | 'limit';

export type ExtractBodyResult =
  { ok: true; body: ExtractActionInput } | { ok: false; field: ExtractField | null };

function validate(candidate: ExtractActionInput): ExtractBodyResult {
  const parsed = extractActionBodySchema.safeParse(candidate);
  if (parsed.success) {
    return { ok: true, body: parsed.data };
  }
  const field = parsed.error.issues[0]?.path[0];
  return { ok: false, field: field === 'noticeId' || field === 'limit' ? field : null };
}

/** No layer chosen means the deployment's configured depth, which the API applies. */
function layersOf(layers: readonly ExtractionLayer[]): ExtractionLayer[] | undefined {
  return layers.length === 0 ? undefined : [...layers];
}

/** The request for one notice, checked by the contract schema; an empty id is not a request. */
export function oneNoticeBody(
  noticeIdText: string,
  layers: readonly ExtractionLayer[],
  force: boolean,
): ExtractBodyResult {
  const noticeId = noticeIdText.trim();
  if (noticeId === '') {
    return { ok: false, field: 'noticeId' };
  }
  return validate({ noticeId, layers: layersOf(layers), force });
}

/** The request for the next batch of pending notices; an empty limit keeps the batch size. */
export function batchBody(
  limitText: string,
  layers: readonly ExtractionLayer[],
  force: boolean,
): ExtractBodyResult {
  const trimmed = limitText.trim();
  const limit = trimmed === '' ? undefined : /^\d+$/.test(trimmed) ? Number(trimmed) : Number.NaN;
  return validate({ limit, layers: layersOf(layers), force });
}
