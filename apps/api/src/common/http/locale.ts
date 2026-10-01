import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import { DEFAULT_LOCALE, type Locale, localeSchema } from '@pintell/contracts';
import type { FastifyRequest } from 'fastify';
import { z } from 'zod';

const langQuerySchema = z.object({ lang: localeSchema }).partial();
/** Browsers send at most a handful of ranges; this bounds the work on a hostile header. */
const MAX_RANGES = 20;

interface LanguageRange {
  readonly locale: Locale;
  readonly quality: number;
}

function parseRange(part: string): LanguageRange | null {
  const [tag = '', ...params] = part.trim().split(';');
  const parsed = localeSchema.safeParse(tag.trim().slice(0, 2).toLowerCase());
  if (!parsed.success || (tag.length > 2 && tag[2] !== '-')) {
    return null;
  }
  const qParam = params.map((param) => param.trim()).find((param) => param.startsWith('q='));
  const quality = qParam === undefined ? 1 : Number(qParam.slice(2));
  return Number.isFinite(quality) && quality > 0 ? { locale: parsed.data, quality } : null;
}

/** The best supported locale in an `Accept-Language` header, or null. */
export function localeFromAcceptLanguage(header: string | undefined): Locale | null {
  if (header === undefined) {
    return null;
  }
  let best: LanguageRange | null = null;
  for (const part of header.split(',').slice(0, MAX_RANGES)) {
    const range = parseRange(part);
    if (range !== null && (best === null || range.quality > best.quality)) {
      best = range;
    }
  }
  return best?.locale ?? null;
}

/**
 * The response language: `?lang=` (explicit choice, and part of the URL so edge
 * caches keep languages apart), then `Accept-Language`, then Uzbek.
 */
export function resolveLocale(request: FastifyRequest): Locale {
  const query = langQuerySchema.safeParse(request.query);
  if (query.success && query.data.lang !== undefined) {
    return query.data.lang;
  }
  return localeFromAcceptLanguage(request.headers['accept-language']) ?? DEFAULT_LOCALE;
}

/** `handler(@RequestLocale() locale: Locale)` */
export const RequestLocale = createParamDecorator(
  (_data: undefined, context: ExecutionContext): Locale =>
    resolveLocale(context.switchToHttp().getRequest<FastifyRequest>()),
);
