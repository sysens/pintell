'use client';

import type { ConsoleDocument } from '@pintell/contracts';
import { INTL_LOCALE_TAGS, type Locale } from '@pintell/i18n';
import { useLocale, useTranslations } from 'next-intl';
import { useMemo } from 'react';

import { useFormat } from '@/lib/format/use-format';

export type ByteUnit = 'bytes' | 'kb' | 'mb' | 'gb';

const BYTE_STEPS: readonly { unit: ByteUnit; size: number }[] = [
  { unit: 'gb', size: 1024 ** 3 },
  { unit: 'mb', size: 1024 ** 2 },
  { unit: 'kb', size: 1024 },
];

/** A byte count in the largest binary unit it fills, to one decimal. */
export function scaleBytes(bytes: number): { value: number; unit: ByteUnit } {
  for (const step of BYTE_STEPS) {
    if (bytes >= step.size) {
      return { unit: step.unit, value: Math.round((bytes / step.size) * 10) / 10 };
    }
  }
  return { unit: 'bytes', value: bytes };
}

/** `part` of `total` as a percentage to one decimal; null when there is nothing to divide. */
export function percentOf(part: number, total: number): number | null {
  return total > 0 ? Math.round((part / total) * 1000) / 10 : null;
}

function decodePath(path: string): string {
  try {
    return decodeURIComponent(path);
  } catch {
    return path;
  }
}

/** A URL as host and path, the part an operator recognises a document by. */
export function urlLabel(url: string): string {
  try {
    const parsed = new URL(url);
    const path = decodePath(parsed.pathname);
    return path === '/' ? parsed.host : `${parsed.host}${path}`;
  } catch {
    return url;
  }
}

/** How a document is named on screen: its filename, else its URL, else its id. */
export function documentName(document: Pick<ConsoleDocument, 'id' | 'filename' | 'url'>): string {
  const filename = document.filename?.trim() ?? '';
  if (filename !== '') {
    return filename;
  }
  return document.url === null ? document.id : urlLabel(document.url);
}

/** Model spend in US dollars; sub-dollar amounts keep four decimals, where the cost is. */
export function formatUsd(value: number, locale: Locale): string {
  return new Intl.NumberFormat([...INTL_LOCALE_TAGS[locale]], {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: value < 1 ? 4 : 2,
  }).format(value);
}

/** Formatters the content screens add to `useFormat()`: sizes, dollars, percentages. */
export function useContentFormat() {
  const locale = useLocale();
  const format = useFormat();
  const tSize = useTranslations('consolePipeline.shared.size');
  const tValue = useTranslations('consoleLayout.value');
  return useMemo(
    () => ({
      bytes: (bytes: number) => {
        const { value, unit } = scaleBytes(bytes);
        return tSize(unit, { value: format.number(value) });
      },
      usd: (value: number) => formatUsd(value, locale),
      /** "42.5%", or the empty mark when the total is zero. */
      percent: (part: number, total: number) => {
        const value = percentOf(part, total);
        return value === null
          ? tValue('empty')
          : tValue('percent', { value: format.number(value) });
      },
    }),
    [locale, format, tSize, tValue],
  );
}

export type ContentFormatters = ReturnType<typeof useContentFormat>;
