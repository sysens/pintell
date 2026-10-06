'use client';

import type { Gate } from '@pintell/contracts';
import { cn } from '@pintell/ui';
import { useTranslations } from 'next-intl';
import { useId } from 'react';

import { useGateDetail } from './decision-labels';
import { tallyVerdicts, VERDICT_STYLES } from './verdict';
import { VerdictTally } from './verdict-tally';

/**
 * The checks code runs before any criterion (deadline, country, registration,
 * language, debarment, JV rule), each with its verdict as icon and word and
 * the sentence that says why and what to do. An open gate is never a failure.
 */
export function DecisionGates({ gates }: { gates: readonly Gate[] }) {
  const t = useTranslations('webCompliance.decision');
  const enums = useTranslations('enums');
  const detailOf = useGateDetail();
  const headingId = useId();
  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-2">
        <h3 id={headingId} className="text-heading text-sm font-semibold">
          {t('gates.title')}
        </h3>
        <VerdictTally counts={tallyVerdicts(gates)} />
      </div>
      {gates.length === 0 ? (
        <p className="text-muted-foreground text-sm">{t('gates.none')}</p>
      ) : (
        <ul className="flex flex-col divide-y">
          {gates.map((gate) => {
            const style = VERDICT_STYLES[gate.verdict];
            return (
              <li key={`${gate.kind}-${gate.reason}`} className="flex items-start gap-2.5 py-2">
                <style.icon
                  aria-hidden="true"
                  className={cn('mt-0.5 size-4 shrink-0', style.text)}
                />
                <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <p className="flex flex-wrap items-baseline gap-x-2 text-sm">
                    <span className="text-heading font-medium">
                      {enums(`gateKind.${gate.kind}`)}
                    </span>
                    <span className={cn('text-xs font-semibold', style.text)}>
                      {enums(`verdict.${gate.verdict}`)}
                    </span>
                  </p>
                  <p className="text-muted-foreground text-xs leading-relaxed">
                    {t(`gateReason.${gate.reason}`, { detail: detailOf(gate) })}
                  </p>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
