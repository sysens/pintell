'use client';

import { JV_EVALUATIONS, type Gate, type JvEvaluation } from '@pintell/contracts';
import { useLocale, useMessages, useTimeZone, useTranslations } from 'next-intl';
import { useCallback } from 'react';

import { formatInstant } from '@/lib/format/dates';
import { useUpstreamLabel } from '@/lib/i18n/use-upstream-label';

const ISO_COUNTRY = /^[A-Z]{2}$/;

function isJvEvaluation(value: string): value is JvEvaluation {
  return (JV_EVALUATIONS as readonly string[]).includes(value);
}

/**
 * The English name of an ISO 3166 code: the product's country vocabulary is
 * keyed by the English names the banks publish. A code `Intl` cannot name is
 * shown as the code, which still identifies the country.
 */
function englishCountry(code: string): string {
  try {
    return new Intl.DisplayNames(['en'], { type: 'region' }).of(code) ?? code;
  } catch {
    return code;
  }
}

/** ISO 639-1 codes as the profile's language names, in the reader's locale. */
export function useLanguageNames(): (codes: readonly string[]) => string {
  const messages = useMessages();
  const names: Readonly<Record<string, string>> = messages.enums.vocab.languages;
  return useCallback((codes) => codes.map((code) => names[code] ?? code).join(', '), [names]);
}

/**
 * A gate's `detail` in words: the deadline as a date, the country by name,
 * the registration system and languages by their profile labels, the JV rule
 * by its label. The API stores the bare fact so the page can phrase it.
 */
export function useGateDetail(): (gate: Gate) => string {
  const locale = useLocale();
  const timeZone = useTimeZone() ?? 'Asia/Tashkent';
  const messages = useMessages();
  const systems: Readonly<Record<string, string>> = messages.enums.vocab.registration_systems;
  const evaluations = useTranslations('enums.jvEvaluation');
  const country = useUpstreamLabel('country');
  const languages = useLanguageNames();
  return useCallback(
    (gate: Gate) => {
      const detail = gate.detail;
      if (detail === null) {
        // No sentence of a detail-less gate asks for {detail}; a dash never leaves a gap.
        return '—';
      }
      switch (gate.kind) {
        case 'deadline':
          return formatInstant(detail, locale, timeZone).date;
        case 'eligibility':
          return country(ISO_COUNTRY.test(detail) ? englishCountry(detail) : detail);
        case 'registration':
          return systems[detail] ?? detail;
        case 'language':
          return languages(detail.split(',').map((code) => code.trim()));
        case 'jv_rules':
          return isJvEvaluation(detail) ? evaluations(detail) : detail;
        case 'debarment':
        case 'bidder_kind':
          return detail;
      }
    },
    [country, evaluations, languages, locale, systems, timeZone],
  );
}
