import {
  tenderCategorySchema,
  type MatchReason,
  type MatchReasonCode,
  type TenderCategory,
} from '@pintell/contracts';

/**
 * The detail sentence under a reason's label, when its parameters carry one.
 * Reason parameters are open-ended (`record<string, string | number>`), so
 * each kind is read defensively: a detail is shown only when every value it
 * needs is present with the right type, otherwise the label stands alone.
 */
export type ReasonDetail =
  | { kind: 'contracts'; count: number; target: number }
  | { kind: 'years'; years: number; target: number }
  | { kind: 'turnover'; ratio: number; target: number }
  | { kind: 'currency'; from: string; to: string }
  | { kind: 'country'; country: string }
  | { kind: 'region'; region: string }
  | { kind: 'category'; category: TenderCategory };

type Params = MatchReason['params'];

function numberParam(params: Params, key: string): number | null {
  const value = params[key];
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function textParam(params: Params, key: string): string | null {
  const value = params[key];
  return typeof value === 'string' && value.trim() !== '' ? value : null;
}

function categoryDetail(params: Params): ReasonDetail | null {
  const parsed = tenderCategorySchema.safeParse(params.category);
  return parsed.success ? { kind: 'category', category: parsed.data } : null;
}

const DETAILS: Partial<Record<MatchReasonCode, (params: Params) => ReasonDetail | null>> = {
  experience_contracts_met: contracts,
  experience_contracts_short: contracts,
  experience_years_met: years,
  experience_years_short: years,
  financial_turnover_met: turnover,
  financial_turnover_short: turnover,
  financial_currency_mismatch: (params) => {
    const from = textParam(params, 'from');
    const to = textParam(params, 'to');
    return from !== null && to !== null ? { kind: 'currency', from, to } : null;
  },
  geography_country_match: country,
  geography_no_presence: country,
  geography_region_match: (params) => {
    const region = textParam(params, 'region');
    return region === null ? null : { kind: 'region', region };
  },
  sector_match: categoryDetail,
  sector_related: categoryDetail,
  sector_mismatch: categoryDetail,
};

function contracts(params: Params): ReasonDetail | null {
  const count = numberParam(params, 'count');
  const target = numberParam(params, 'target');
  return count !== null && target !== null ? { kind: 'contracts', count, target } : null;
}

function years(params: Params): ReasonDetail | null {
  const value = numberParam(params, 'years');
  const target = numberParam(params, 'target');
  return value !== null && target !== null ? { kind: 'years', years: value, target } : null;
}

function turnover(params: Params): ReasonDetail | null {
  const ratio = numberParam(params, 'ratio');
  const target = numberParam(params, 'target');
  return ratio !== null && target !== null ? { kind: 'turnover', ratio, target } : null;
}

function country(params: Params): ReasonDetail | null {
  const value = textParam(params, 'country');
  return value === null ? null : { kind: 'country', country: value };
}

export function reasonDetail(reason: MatchReason): ReasonDetail | null {
  return DETAILS[reason.code]?.(reason.params) ?? null;
}

/**
 * How a reason reads: `favourable` counts for the tender, `adverse` against it
 * (warning colour), `unknown` says only that a fact is missing, so it must not
 * wear the tick of a met one.
 */
export type ReasonTone = 'favourable' | 'adverse' | 'unknown';

export function reasonTone(code: MatchReasonCode): ReasonTone {
  if (code.endsWith('_unknown') || code === 'no_requirements') {
    return 'unknown';
  }
  return code.endsWith('_short') ||
    code.endsWith('_mismatch') ||
    code === 'geography_no_presence' ||
    code === 'eligibility_failed'
    ? 'adverse'
    : 'favourable';
}

/**
 * The reasons without repeats: two dimensions (or two tests inside one) can
 * give the same reason with the same figures, which would read as two lines
 * saying one thing.
 */
export function distinctReasons(reasons: readonly MatchReason[]): MatchReason[] {
  const seen = new Set<string>();
  return reasons.filter((reason) => {
    const key = `${reason.code}:${JSON.stringify(Object.entries(reason.params).sort())}`;
    if (seen.has(key)) {
      return false;
    }
    seen.add(key);
    return true;
  });
}
