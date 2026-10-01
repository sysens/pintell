'use client';

import { PLANS, type ConsoleOrganizationDetail, type Plan } from '@pintell/contracts';
import {
  Input,
  KeyValueList,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@pintell/ui';
import { useTranslations } from 'next-intl';
import { useId, useState } from 'react';

import { SectionCard } from '@/components/data/section-card';
import { ConfirmActionButton } from '@/components/feedback/confirm-action-button';
import type { Formatters } from '@/lib/format/use-format';

import { useUpdateOrganization } from './use-organization-mutations';

/** A whole token count, or null when the text is not one. Empty text is not a count. */
export function parseTokenCount(text: string): number | null {
  const trimmed = text.trim();
  if (!/^\d+$/.test(trimmed)) {
    return null;
  }
  const value = Number(trimmed);
  return Number.isSafeInteger(value) ? value : null;
}

/**
 * Plan and monthly token limit. Mount it with a key derived from the saved plan and
 * limit, so the inputs start again from the server's values after each change.
 */
export function AllowanceCard({
  organization,
  format,
}: {
  organization: ConsoleOrganizationDetail;
  format: Formatters;
}) {
  const t = useTranslations('consoleOrganizations.allowance');
  const tEnums = useTranslations('enums.plan');
  const tValue = useTranslations('consoleLayout.value');
  const planId = useId();
  const limitId = useId();
  const hintId = useId();
  const [plan, setPlan] = useState<Plan>(organization.plan);
  const [limitText, setLimitText] = useState(
    organization.tokenLimitOverride === null ? '' : String(organization.tokenLimitOverride),
  );

  const planMutation = useUpdateOrganization(organization.id, (updated) =>
    t('planSaved', { plan: tEnums(updated.plan) }),
  );
  const limitMutation = useUpdateOrganization(organization.id, () => t('overrideSaved'));
  const inheritMutation = useUpdateOrganization(organization.id, () => t('inherited'));

  const limit = parseTokenCount(limitText);
  const limitInvalid = limitText.trim() !== '' && limit === null;
  const limitChanged = limit !== null && limit !== organization.tokenLimitOverride;

  return (
    <SectionCard
      title={t('title')}
      description={t('description')}
      contentClassName="flex flex-col gap-5"
    >
      <KeyValueList
        items={[
          {
            id: 'used',
            label: t('used'),
            value: t('usedValue', {
              used: format.number(organization.usedTokens),
              count: organization.requests,
            }),
          },
          {
            id: 'effective',
            label: t('effective'),
            value:
              organization.effectiveLimit === null
                ? tValue('unlimited')
                : format.number(organization.effectiveLimit),
          },
          {
            id: 'source',
            label: t('source'),
            value: organization.tokenLimitOverride === null ? t('fromPlan') : t('fromOverride'),
          },
        ]}
      />

      <div className="flex flex-wrap items-end gap-3">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={planId}>{t('plan')}</Label>
          <Select
            value={plan}
            onValueChange={(next) => {
              const chosen = PLANS.find((item) => item === next);
              if (chosen !== undefined) {
                setPlan(chosen);
              }
            }}
          >
            <SelectTrigger id={planId} size="sm" className="min-w-44">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {PLANS.map((item) => (
                <SelectItem key={item} value={item}>
                  {tEnums(item)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <ConfirmActionButton
          mutation={planMutation}
          variables={{ plan }}
          disabled={plan === organization.plan}
          label={t('changePlan')}
          title={t('planTitle', { name: organization.name, plan: tEnums(plan) })}
          description={t('planBody')}
        />
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor={limitId}>{t('override')}</Label>
        <div className="flex flex-wrap items-center gap-2">
          <Input
            id={limitId}
            inputMode="numeric"
            autoComplete="off"
            value={limitText}
            aria-describedby={hintId}
            aria-invalid={limitInvalid}
            className="h-8 w-48 tabular-nums"
            onChange={(event) => {
              setLimitText(event.target.value);
            }}
          />
          <ConfirmActionButton
            mutation={limitMutation}
            variables={{ tokenLimitOverride: limit ?? 0 }}
            disabled={!limitChanged}
            label={t('saveOverride')}
            title={t('overrideTitle', {
              name: organization.name,
              limit: format.number(limit ?? 0),
            })}
            description={t('overrideBody')}
          />
          {organization.tokenLimitOverride === null ? null : (
            <ConfirmActionButton
              mutation={inheritMutation}
              variables={{ tokenLimitOverride: null }}
              variant="ghost"
              label={t('inherit')}
              title={t('inheritTitle', { name: organization.name })}
              description={t('inheritBody')}
            />
          )}
        </div>
        <p
          id={hintId}
          className={limitInvalid ? 'text-destructive text-xs' : 'text-muted-foreground text-xs'}
        >
          {limitInvalid ? t('overrideInvalid') : t('overrideHint')}
        </p>
      </div>
    </SectionCard>
  );
}
