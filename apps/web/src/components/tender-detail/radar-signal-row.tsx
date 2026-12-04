import {
  bidderRoleSchema,
  type RadarEvidence,
  type RadarFinding,
  type RadarResult,
  type RadarSeverity,
} from '@pintell/contracts';
import { cn } from '@pintell/ui';
import { useLocale, useTranslations } from 'next-intl';

import { radarFactValues } from '@/lib/tenders/radar-facts';

import { RadarEvidenceList } from './radar-evidence';
import { BankRule, LevelWhy, RadarFold, WhatToDo } from './radar-signal-notes';

/** The level is written out beside it; the square only repeats it, as every status on the site. */
const MARKER: Readonly<Record<RadarSeverity, string>> = {
  high: 'bg-destructive',
  medium: 'bg-warning',
  low: 'bg-muted-foreground',
  info: 'border-muted-foreground border',
};

/** Level, check, what was found, basis: the columns once the block is wide enough. */
export const RADAR_COLUMNS = '@3xl:grid-cols-[7.5rem_minmax(0,13rem)_minmax(0,1fr)_8rem]';
/** Findings shown per check; the rest are counted. */
const SHOWN = 5;
/** Source texts shown per check. */
const QUOTES = 8;

export function SeverityMark({
  severity,
  className,
}: {
  severity: RadarSeverity;
  className?: string;
}) {
  const enums = useTranslations('enums');
  return (
    <span className={cn('label-mono text-heading inline-flex items-center gap-2', className)}>
      <span aria-hidden="true" className={cn('size-2 shrink-0', MARKER[severity])} />
      {enums(`radarSeverity.${severity}`)}
    </span>
  );
}

/** The column titles above a scope's signals; each cell also names itself to screen readers. */
export function RadarColumns() {
  const t = useTranslations('webTenders.radar.columns');
  return (
    <div aria-hidden="true" className="@container border-b">
      <div
        className={cn(
          'label-mono text-muted-foreground hidden gap-x-4 px-4 py-2 @3xl:grid',
          RADAR_COLUMNS,
        )}
      >
        <span>{t('level')}</span>
        <span>{t('check')}</span>
        <span>{t('found')}</span>
        <span>{t('basis')}</span>
      </div>
    </div>
  );
}

/** The source texts of the shown findings, each once. */
function evidenceOf(findings: RadarResult['findings']): RadarEvidence[] {
  const seen = new Set<string>();
  return findings
    .flatMap((finding) => finding.evidence)
    .filter((item) => {
      const key = `${item.kind}|${item.noticeId ?? ''}|${item.quote}`;
      if (seen.has(key)) {
        return false;
      }
      seen.add(key);
      return true;
    })
    .slice(0, QUOTES);
}

/** Facts as the reader's language writes them: money, shares, dates, roles. */
function useFactValues(): (
  finding: Parameters<typeof radarFactValues>[0],
) => ReturnType<typeof radarFactValues> {
  const locale = useLocale();
  const t = useTranslations('webTenders.radar');
  const enums = useTranslations('enums');
  return (finding) =>
    radarFactValues(finding, locale, {
      role: (role) => {
        const parsed = bidderRoleSchema.safeParse(role);
        return parsed.success ? enums(`bidderRole.${parsed.data}`) : role;
      },
      millions: (amount, currency) => t('millions', { amount, currency }),
      none: t('noValue'),
      period: (from, until) =>
        until === null ? t('periodOpen', { from }) : t('period', { from, until }),
    });
}

/** A finding as one sentence filled from its facts; the decision card reuses it. */
export function useFindingText(): (finding: Pick<RadarFinding, 'kind' | 'facts'>) => string {
  const enums = useTranslations('enums');
  const values = useFactValues();
  return (finding) => enums(`radarFinding.${finding.kind}`, values(finding));
}

/** What a check that found nothing read, from its `checked` facts. */
export function useClearText(): (result: Pick<RadarResult, 'code' | 'checked'>) => string {
  const clear = useTranslations('webTenders.radarClear');
  const values = useFactValues();
  return (result) => clear(result.code, values({ facts: result.checked }));
}

/**
 * One check that found something, as a ledger row: its level, its name and
 * what it compares, each finding in a sentence filled from the published
 * facts, and the source texts behind them one click away.
 */
export function RadarSignalRow({ result }: { result: RadarResult }) {
  const t = useTranslations('webTenders.radar');
  const columns = useTranslations('webTenders.radar.columns');
  const enums = useTranslations('enums');
  const text = useFindingText();
  const shown = result.findings.slice(0, SHOWN);
  const evidence = evidenceOf(shown);
  const severity = result.severity ?? 'info';
  return (
    <li className="@container" data-radar={result.code}>
      <div className={cn('grid gap-x-4 gap-y-2 px-4 py-3.5', RADAR_COLUMNS)}>
        <div>
          <span className="sr-only">{columns('level')}: </span>
          <SeverityMark severity={severity} />
        </div>
        <div className="flex min-w-0 flex-col gap-1">
          <h4 className="text-heading text-sm leading-snug font-semibold">
            {enums(`radarCode.${result.code}`)}
          </h4>
          <p className="text-muted-foreground text-xs leading-relaxed">
            {enums(`radarCodeHint.${result.code}`)}
          </p>
        </div>
        <div className="flex min-w-0 flex-col gap-2">
          <span className="sr-only">{columns('found')}: </span>
          <ul className="flex flex-col gap-1.5">
            {shown.map((finding, index) => (
              <li
                key={`${finding.kind}-${String(index)}`}
                className="flex flex-col gap-0.5 text-sm leading-relaxed"
              >
                <span className="break-words">{text(finding)}</span>
                {finding.severity === severity && finding.confidence === 'verified' ? null : (
                  <span className="text-muted-foreground flex flex-wrap items-center gap-x-3 text-xs">
                    {finding.severity === severity ? null : (
                      <SeverityMark severity={finding.severity} />
                    )}
                    {finding.confidence === 'verified'
                      ? null
                      : enums(`radarConfidence.${finding.confidence}`)}
                  </span>
                )}
              </li>
            ))}
          </ul>
          {result.findings.length > SHOWN ? (
            <p className="text-muted-foreground text-xs">
              {t('more', { count: result.findings.length - SHOWN })}
            </p>
          ) : null}
          <WhatToDo code={result.code} />
          <div className="flex flex-col">
            {evidence.length === 0 ? null : (
              <RadarFold label={t('evidence', { count: evidence.length })}>
                <RadarEvidenceList items={evidence} />
              </RadarFold>
            )}
            {result.rule === undefined ? null : (
              <BankRule rule={result.rule} citedEdition={result.checked.citedEdition} />
            )}
            <LevelWhy code={result.code} severity={severity} />
          </div>
        </div>
        <p className="label-mono text-muted-foreground">
          <span className="sr-only">{columns('basis')}: </span>
          {enums(`radarBasis.${result.basis}`)}
        </p>
      </div>
    </li>
  );
}
