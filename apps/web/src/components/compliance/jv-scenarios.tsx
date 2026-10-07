'use client';

import type {
  Assessment,
  JvScenario,
  JvScenarioResult,
  JvSimulation,
  TierCounts,
  Verdict,
} from '@pintell/contracts';
import { Badge, cn } from '@pintell/ui';
import { useLocale, useTranslations } from 'next-intl';
import { useMemo } from 'react';

import { inLocale } from '@/lib/compliance/localized';
import {
  isApplicable,
  orderedScenarios,
  verdictDifferences,
  type VerdictDifference,
} from '@/lib/compliance/jv';

import { VERDICT_STYLES } from './verdict';

function TierLine({ label, counts }: { label: string; counts: TierCounts }) {
  const t = useTranslations('webCompliance.jv');
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 py-1.5">
      <dt className="text-muted-foreground text-xs">{label}</dt>
      <dd className="flex flex-col items-end text-right">
        {counts.total === 0 ? (
          <span className="text-muted-foreground text-xs">{t('noneRead')}</span>
        ) : (
          <>
            <span className="text-heading text-sm font-semibold tabular-nums">
              {t('met', { satisfied: counts.satisfied, total: counts.total })}
            </span>
            <span className="text-muted-foreground text-xs tabular-nums">
              {t('breakdown', { failed: counts.failed, unknown: counts.unknown })}
            </span>
          </>
        )}
      </dd>
    </div>
  );
}

function ScenarioCard({
  result,
  applicable,
  excluded,
}: {
  result: JvScenarioResult;
  applicable: boolean;
  /** The tender forbids a joint venture, so this reading cannot be used. */
  excluded: boolean;
}) {
  const t = useTranslations('webCompliance.jv');
  const recommendations = useTranslations('enums.recommendation');
  return (
    <li
      aria-current={applicable ? 'true' : undefined}
      className={cn(
        'flex flex-col gap-2 rounded-lg border p-3',
        applicable ? 'border-foreground bg-muted/40 ring-foreground ring-1' : null,
        excluded ? 'opacity-70' : null,
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="text-heading text-sm font-semibold">{t(`scenario.${result.scenario}`)}</h4>
        {applicable ? <Badge variant="default">{t('applies')}</Badge> : null}
        {excluded ? <Badge variant="outline">{t('notAllowed')}</Badge> : null}
      </div>
      <p className="text-muted-foreground text-xs">{t(`scenarioLead.${result.scenario}`)}</p>
      <p className="text-sm font-medium">{recommendations(result.recommendation)}</p>
      <dl className="flex flex-col divide-y border-t">
        <TierLine label={t('minimum')} counts={result.minimum} />
        <TierLine label={t('gateCriteria')} counts={result.gateCriteria} />
      </dl>
    </li>
  );
}

/**
 * The three readings side by side (M3 §4.5), each with its advice and the
 * coverage of the minimum and gate criteria. The reading the tender's rules
 * point to is outlined and named, never marked by colour alone; when the
 * tender forbids a joint venture, the two JV readings say so.
 */
export function JvScenarioCards({ simulation }: { simulation: JvSimulation }) {
  const forbidden = simulation.outcome === 'not_allowed';
  return (
    <ul className="grid gap-3 @2xl:grid-cols-3">
      {orderedScenarios(simulation).map((result) => (
        <ScenarioCard
          key={result.scenario}
          result={result}
          applicable={isApplicable(simulation, result.scenario)}
          excluded={forbidden && result.scenario !== 'alone'}
        />
      ))}
    </ul>
  );
}

function VerdictCell({ verdict }: { verdict: Verdict | null }) {
  const enums = useTranslations('enums.verdict');
  if (verdict === null) {
    return <td className="text-muted-foreground px-2 py-1.5">—</td>;
  }
  const style = VERDICT_STYLES[verdict];
  return (
    <td className="px-2 py-1.5">
      <span className={cn('inline-flex items-center gap-1 text-xs font-medium', style.text)}>
        <style.icon aria-hidden="true" className="size-3.5 shrink-0" />
        {enums(verdict)}
      </span>
    </td>
  );
}

/**
 * The criteria whose verdict changes with the reading, each named by its own
 * label from the assessment, folded so the scenarios stay the headline.
 */
export function JvDifferences({
  simulation,
  groups,
}: {
  simulation: JvSimulation;
  groups: Assessment['groups'];
}) {
  const t = useTranslations('webCompliance.jv');
  const locale = useLocale();
  const labels = useMemo(() => {
    const byId = new Map<string, string>();
    for (const group of groups) {
      for (const requirement of group.requirements) {
        byId.set(requirement.id, inLocale(requirement.labels, locale));
      }
    }
    return byId;
  }, [groups, locale]);
  const differences: VerdictDifference[] = useMemo(
    () => verdictDifferences(simulation),
    [simulation],
  );
  const scenarios: JvScenario[] = orderedScenarios(simulation).map((result) => result.scenario);
  if (differences.length === 0) {
    return <p className="text-muted-foreground text-xs">{t('noDifferences')}</p>;
  }
  return (
    <details className="group">
      <summary className="text-link cursor-pointer text-sm font-semibold">
        {t('differences', { count: differences.length })}
      </summary>
      <div className="mt-2 overflow-x-auto">
        <table className="w-full min-w-[32rem] border-collapse text-left text-sm">
          <thead>
            <tr className="text-muted-foreground border-b text-xs">
              <th scope="col" className="px-2 py-1.5 font-medium">
                {t('criterion')}
              </th>
              {scenarios.map((scenario) => (
                <th key={scenario} scope="col" className="px-2 py-1.5 font-medium">
                  {t(`scenario.${scenario}`)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y">
            {differences.map((difference) => (
              <tr key={difference.requirementId}>
                <th scope="row" className="px-2 py-1.5 font-normal">
                  {labels.get(difference.requirementId) ?? t('unnamed')}
                </th>
                {scenarios.map((scenario) => (
                  <VerdictCell key={scenario} verdict={difference.verdicts[scenario]} />
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}
