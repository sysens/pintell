'use client';

import { PLANS, type Plan, type PlanTokenLimits, type QuotaPolicy } from '@pintell/contracts';
import {
  Checkbox,
  Input,
  Label,
  PageHeader,
  Skeleton,
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@pintell/ui';
import { useQuery } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useState } from 'react';

import { SectionCard } from '@/components/data/section-card';
import { ConfirmActionButton } from '@/components/feedback/confirm-action-button';
import { QueryError } from '@/components/feedback/query-error';
import { queryKeys } from '@/lib/api/query-keys';
import { useApi } from '@/lib/api/use-api';
import { useFormat, type Formatters } from '@/lib/format/use-format';

import { parseTokenCount } from './allowance-card';
import { useUpdateQuotaPolicy } from './use-organization-mutations';

interface PlanDraft {
  unlimited: boolean;
  text: string;
}

type Drafts = Readonly<Record<Plan, PlanDraft>>;

function toDrafts(limits: PlanTokenLimits): Drafts {
  const draft = (limit: number | null): PlanDraft =>
    limit === null ? { unlimited: true, text: '' } : { unlimited: false, text: String(limit) };
  return {
    trial: draft(limits.trial),
    standard: draft(limits.standard),
    enterprise: draft(limits.enterprise),
  };
}

/** The limits the drafts describe, or null while any plan's number is not a whole count. */
export function draftsToLimits(drafts: Drafts): PlanTokenLimits | null {
  const limits: Partial<Record<Plan, number | null>> = {};
  for (const plan of PLANS) {
    const { unlimited, text } = drafts[plan];
    const value = unlimited ? null : parseTokenCount(text);
    if (!unlimited && value === null) {
      return null;
    }
    limits[plan] = value;
  }
  return {
    trial: limits.trial ?? null,
    standard: limits.standard ?? null,
    enterprise: limits.enterprise ?? null,
  };
}

function PolicyForm({ policy, format }: { policy: QuotaPolicy; format: Formatters }) {
  const t = useTranslations('consoleOrganizations.quota');
  const tPlan = useTranslations('enums.plan');
  const [drafts, setDrafts] = useState<Drafts>(() => toDrafts(policy.monthlyTokens));
  const save = useUpdateQuotaPolicy(t('saved'));
  const limits = draftsToLimits(drafts);
  const changed =
    limits !== null && PLANS.some((plan) => limits[plan] !== policy.monthlyTokens[plan]);
  const update = (plan: Plan, patch: Partial<PlanDraft>) => {
    setDrafts((current) => ({ ...current, [plan]: { ...current[plan], ...patch } }));
  };
  const updater = policy.updatedBy?.name ?? null;

  return (
    <SectionCard
      title={t('title')}
      description={
        policy.updatedAt === null
          ? t('neverUpdated')
          : updater === null
            ? t('updatedUnknown', { date: format.dateTime(policy.updatedAt) })
            : t('updated', { date: format.dateTime(policy.updatedAt), name: updater })
      }
      flush
    >
      <Table>
        <TableCaption className="sr-only">{t('title')}</TableCaption>
        <TableHeader>
          <TableRow>
            <TableHead>{t('plan')}</TableHead>
            <TableHead>{t('limit')}</TableHead>
            <TableHead>{t('unlimited')}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {PLANS.map((plan) => {
            const draft = drafts[plan];
            const invalid = !draft.unlimited && parseTokenCount(draft.text) === null;
            const inputId = `quota-${plan}`;
            return (
              <TableRow key={plan}>
                <TableCell className="font-semibold">
                  <Label htmlFor={inputId}>{tPlan(plan)}</Label>
                </TableCell>
                <TableCell>
                  <Input
                    id={inputId}
                    inputMode="numeric"
                    autoComplete="off"
                    disabled={draft.unlimited}
                    value={draft.unlimited ? '' : draft.text}
                    aria-invalid={invalid}
                    className="h-8 w-48 tabular-nums"
                    onChange={(event) => {
                      update(plan, { text: event.target.value });
                    }}
                  />
                </TableCell>
                <TableCell>
                  <Checkbox
                    checked={draft.unlimited}
                    aria-label={`${tPlan(plan)}: ${t('unlimited')}`}
                    onCheckedChange={(state) => {
                      update(plan, { unlimited: state === true });
                    }}
                  />
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
      <div className="flex flex-wrap items-center gap-3 border-t p-4">
        <ConfirmActionButton
          mutation={save}
          variables={{ monthlyTokens: limits ?? policy.monthlyTokens }}
          disabled={!changed}
          variant="default"
          label={t('save')}
          title={t('saveTitle')}
          description={t('saveBody')}
        />
        {limits === null ? <p className="text-destructive text-xs">{t('invalid')}</p> : null}
      </div>
    </SectionCard>
  );
}

/** Default monthly token allowance per plan (L-51 quota policy). */
export function QuotaPolicyView() {
  const t = useTranslations('consoleOrganizations.quota');
  const api = useApi();
  const format = useFormat();
  const query = useQuery({
    queryKey: queryKeys.quotaPolicy,
    queryFn: ({ signal }) => api.console.quotaPolicy.get({ signal }),
  });
  return (
    <div className="flex max-w-3xl flex-col gap-4">
      <PageHeader title={t('title')} description={t('description')} />
      {query.data !== undefined ? (
        <PolicyForm key={query.data.updatedAt ?? 'initial'} policy={query.data} format={format} />
      ) : query.isError ? (
        <QueryError error={query.error} onRetry={() => void query.refetch()} />
      ) : (
        <Skeleton className="h-64" />
      )}
    </div>
  );
}
