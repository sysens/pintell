'use client';

import type { Assessment } from '@pintell/contracts';
import { ListChecksIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { PanelFrame } from '@/components/tender-detail/panel-frame';
import type { Declarations } from '@/lib/compliance/use-declarations';

import { RequirementCard } from './requirement-card';
import { TALLY_ORDER, tallyVerdicts, VERDICT_STYLES } from './verdict';

export interface RequirementGroupsProps {
  assessment: Assessment;
  declarations: Declarations;
  activeRequirementId: string | null;
  onShow: (requirementId: string) => void;
  /** A new assessment is loading. */
  refreshing: boolean;
}

/** The requirements in their sections, and the rows left out. */
export function RequirementGroups({
  assessment,
  declarations,
  activeRequirementId,
  onShow,
  refreshing,
}: RequirementGroupsProps) {
  const t = useTranslations('webCompliance.requirements');
  const layout = useTranslations('webCompliance.layout');
  const groups = useTranslations('enums.requirementGroup');
  const { excluded } = assessment;
  // Every row shown, counted or not (awaiting review, not applicable).
  const shown = assessment.groups.reduce((sum, group) => sum + group.requirements.length, 0);
  return (
    <PanelFrame title={t('title', { count: shown })} icon={<ListChecksIcon aria-hidden="true" />}>
      <div className="flex flex-col gap-5" aria-busy={refreshing}>
        {declarations.error === null ? null : (
          <p
            role="alert"
            className="border-destructive/30 bg-destructive/5 text-destructive-foreground rounded-md border px-3 py-2 text-sm"
          >
            {t('saveFailed', { reason: declarations.error })}
          </p>
        )}
        {assessment.groups.map((group) => {
          // Only counted rows tally: awaiting review and not applicable decide nothing.
          const counts = tallyVerdicts(
            group.requirements.filter((requirement) => requirement.standing === 'counted'),
          );
          return (
            <section
              key={group.group}
              aria-labelledby={`group-${group.group}`}
              className="flex flex-col gap-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-2">
                <h3 id={`group-${group.group}`} className="text-heading text-sm font-semibold">
                  {groups(group.group)}{' '}
                  <span className="text-muted-foreground font-normal tabular-nums">
                    ({group.requirements.length})
                  </span>
                </h3>
                <p className="flex items-center gap-2.5 text-xs font-semibold tabular-nums">
                  <span className="sr-only">
                    {layout('groupCounts', {
                      satisfied: counts.satisfied,
                      failed: counts.failed,
                      unknown: counts.unknown,
                    })}
                  </span>
                  {TALLY_ORDER.filter((verdict) => counts[verdict] > 0).map((verdict) => {
                    const style = VERDICT_STYLES[verdict];
                    return (
                      <span
                        key={verdict}
                        aria-hidden="true"
                        className={`inline-flex items-center gap-1 ${style.text}`}
                      >
                        <style.icon className="size-3.5" />
                        {counts[verdict]}
                      </span>
                    );
                  })}
                </p>
              </div>
              {group.requirements.map((requirement) => (
                <RequirementCard
                  key={requirement.id}
                  requirement={requirement}
                  answer={declarations.answer(requirement.id, requirement.declaration)}
                  saving={declarations.saving(requirement.id)}
                  active={activeRequirementId === requirement.id}
                  onShow={onShow}
                  onAnswer={declarations.press}
                />
              ))}
            </section>
          );
        })}
        {excluded.notFound + excluded.valueMismatch + excluded.superseded + excluded.rejected >
        0 ? (
          <p className="text-muted-foreground border-t pt-3 text-xs">
            {t('excluded', {
              notFound: excluded.notFound,
              valueMismatch: excluded.valueMismatch,
              superseded: excluded.superseded,
              rejected: excluded.rejected,
            })}
          </p>
        ) : null}
      </div>
    </PanelFrame>
  );
}
