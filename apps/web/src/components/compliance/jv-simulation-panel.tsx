'use client';

import type { Assessment, JvOutcome } from '@pintell/contracts';
import { Alert, AlertDescription, type AlertVariant, Button, Label } from '@pintell/ui';
import { useMutation } from '@tanstack/react-query';
import {
  BanIcon,
  CircleCheckIcon,
  HandshakeIcon,
  LoaderCircleIcon,
  MessageCircleQuestionMarkIcon,
  type LucideIcon,
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useId, useState } from 'react';

import { NativeSelect } from '@/components/market/native-select';
import { PanelFrame } from '@/components/tender-detail/panel-frame';
import { useApiClient, useApiErrorMessage } from '@/lib/api/browser';
import { usePartnerList } from '@/lib/profile/queries';

import { JvClarificationLetter } from './jv-clarification';
import { JvDifferences, JvScenarioCards } from './jv-scenarios';

/** A forbidden JV is a refusal; an unclear rule is work to do; a stated rule is an answer. */
const OUTCOME_TONES: Readonly<Record<JvOutcome, { icon: LucideIcon; variant: AlertVariant }>> = {
  applies: { icon: CircleCheckIcon, variant: 'default' },
  pending_clarification: { icon: MessageCircleQuestionMarkIcon, variant: 'warning' },
  not_allowed: { icon: BanIcon, variant: 'destructive' },
};

export interface JvSimulationPanelProps {
  tenderId: string;
  /** The assessment's requirements, to name the criteria a reading changes. */
  groups: Assessment['groups'];
  /** The tender's title and reference, for the clarification request. */
  title: string;
  reference: string | null;
}

/**
 * "Bid with a partner" (M3 §4.5): one of the organization's own partners,
 * and the tender read alone, with the members' experience combined, and with
 * each member measured on its own. Shown only once the organization has a
 * partner; when the tender is silent on how a joint venture is measured, the
 * question for the client comes ready to copy.
 */
export function JvSimulationPanel({ tenderId, groups, title, reference }: JvSimulationPanelProps) {
  const t = useTranslations('webCompliance.jv');
  const describe = useApiErrorMessage();
  const api = useApiClient();
  const selectId = useId();
  const partners = usePartnerList();
  const [chosen, setChosen] = useState<string | null>(null);
  const simulate = useMutation({
    mutationFn: (partnerId: string) => api.organization.partners.simulate(tenderId, partnerId),
  });

  const items = partners.data?.items ?? [];
  if (items.length === 0) {
    return null;
  }
  // A partner removed since it was chosen falls back to the first one listed.
  const partnerId = items.find((partner) => partner.id === chosen)?.id ?? items[0]?.id ?? '';
  const result = simulate.data?.partnerId === partnerId ? simulate.data : undefined;
  const tone = result === undefined ? null : OUTCOME_TONES[result.outcome];

  return (
    <PanelFrame
      title={t('title')}
      icon={<HandshakeIcon aria-hidden="true" />}
      description={t('lead')}
      panelClassName="flex flex-col gap-4"
    >
      <div className="flex flex-wrap items-end gap-3">
        <div className="flex min-w-48 flex-1 flex-col gap-1">
          <Label htmlFor={selectId}>{t('partner')}</Label>
          <NativeSelect
            id={selectId}
            wrapperClassName="w-full"
            value={partnerId}
            disabled={simulate.isPending}
            onChange={(event) => {
              setChosen(event.target.value);
            }}
          >
            {items.map((partner) => (
              <option key={partner.id} value={partner.id}>
                {partner.name}
              </option>
            ))}
          </NativeSelect>
        </div>
        <Button
          className="max-sm:h-11"
          disabled={simulate.isPending || partnerId === ''}
          onClick={() => {
            simulate.mutate(partnerId);
          }}
        >
          {simulate.isPending ? (
            <LoaderCircleIcon aria-hidden="true" className="animate-spin" />
          ) : (
            <HandshakeIcon aria-hidden="true" />
          )}
          {simulate.isPending ? t('running') : t('run')}
        </Button>
      </div>
      {simulate.error === null ? null : (
        <p role="alert" className="text-destructive-foreground text-sm">
          {describe(simulate.error)}
        </p>
      )}
      <div aria-live="polite" aria-busy={simulate.isPending} className="flex flex-col gap-4">
        {result === undefined || tone === null ? null : (
          <>
            <Alert variant={tone.variant}>
              <tone.icon aria-hidden="true" />
              <AlertDescription className="text-foreground">
                {t(`outcome.${result.outcome}`)}
              </AlertDescription>
            </Alert>
            <JvScenarioCards simulation={result} />
            <JvDifferences simulation={result} groups={groups} />
            {result.outcome === 'pending_clarification' ? (
              <JvClarificationLetter title={title} reference={reference} />
            ) : null}
            <p className="text-muted-foreground text-xs leading-relaxed">{t('disclaimer')}</p>
          </>
        )}
      </div>
    </PanelFrame>
  );
}
