'use client';

import { MAX_PARTNERS, type Partner } from '@pintell/contracts';
import { Badge, Button } from '@pintell/ui';
import { EyeIcon, HandshakeIcon, PencilIcon, PlusIcon, Trash2Icon } from 'lucide-react';
import { useLocale, useTimeZone, useTranslations } from 'next-intl';
import { useState } from 'react';

import { PanelState } from '@/components/compliance/panel-state';
import { DetailSection } from '@/components/market/detail-section';
import { formatInstant } from '@/lib/format/dates';
import type { CountryOption } from '@/lib/i18n/countries';
import { partnerSummary } from '@/lib/profile/partner-form';
import { usePartnerList } from '@/lib/profile/queries';
import { PARTNERS_LETTER, PROFILE_SECTION_IDS } from '@/lib/profile/sections';

import { PartnerDialog } from './partner-dialog';
import { RemovePartnerDialog } from './remove-partner-dialog';

function PartnerItem({
  partner,
  countryLabel,
  canEdit,
  onOpen,
  onRemove,
}: {
  partner: Partner;
  countryLabel: string | null;
  canEdit: boolean;
  onOpen: () => void;
  onRemove: () => void;
}) {
  const t = useTranslations('webProfile.partners');
  const actions = useTranslations('common.action');
  const locale = useLocale();
  const timeZone = useTimeZone() ?? 'Asia/Tashkent';
  const summary = partnerSummary(partner.capability);
  return (
    <li className="flex flex-col gap-2 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-start sm:justify-between">
      <div className="flex min-w-0 flex-col gap-1">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="text-heading text-sm font-semibold">{partner.name}</h3>
          <Badge variant="secondary">{t(`relationship.${partner.relationship}`)}</Badge>
        </div>
        <p className="text-muted-foreground text-xs">{countryLabel ?? t('noCountry')}</p>
        <p className="text-foreground text-xs tabular-nums">
          {t('summary', { projects: summary.projects, years: summary.turnoverYears })}
        </p>
        <p className="text-muted-foreground text-xs">
          {t('updated', { date: formatInstant(partner.updatedAt, locale, timeZone).date })}
        </p>
      </div>
      <div className="flex shrink-0 flex-wrap gap-1.5">
        <Button
          variant="outline"
          size="sm"
          className="max-sm:h-11"
          aria-label={
            canEdit ? t('edit', { name: partner.name }) : t('view', { name: partner.name })
          }
          onClick={onOpen}
        >
          {canEdit ? <PencilIcon aria-hidden="true" /> : <EyeIcon aria-hidden="true" />}
          <span aria-hidden="true">{canEdit ? actions('edit') : actions('open')}</span>
        </Button>
        {canEdit ? (
          <Button
            variant="ghost"
            size="sm"
            className="max-sm:h-11"
            aria-label={t('remove', { name: partner.name })}
            onClick={onRemove}
          >
            <Trash2Icon aria-hidden="true" />
            <span aria-hidden="true">{actions('delete')}</span>
          </Button>
        ) : null}
      </div>
    </li>
  );
}

/** Which dialog is open: a partner's form (null adds one) or a removal to confirm. */
type Open = { kind: 'form'; partner: Partner | null } | { kind: 'remove'; partner: Partner };

/**
 * M3 section H: the firms the organization would bid with, each with how it
 * is known and how much of its record is declared. Administrators add, edit
 * and remove them (at most `MAX_PARTNERS`); members read them. A tender's
 * compliance page reads a joint venture with any of them.
 */
export function PartnersSection({
  canEdit,
  countries,
  currentYear,
}: {
  canEdit: boolean;
  countries: readonly CountryOption[];
  currentYear: number;
}) {
  const t = useTranslations('webProfile.partners');
  const query = usePartnerList();
  const [open, setOpen] = useState<Open | null>(null);
  const items = query.data?.items ?? [];
  const full = items.length >= MAX_PARTNERS;
  const labelOf = (country: string | null): string | null =>
    country === null
      ? null
      : (countries.find((option) => option.value === country)?.label ?? country);
  const close = (): void => {
    setOpen(null);
  };

  return (
    <DetailSection
      id={PROFILE_SECTION_IDS.partners}
      title={`${PARTNERS_LETTER}. ${t('title')}`}
      description={t('lead')}
      icon={<HandshakeIcon aria-hidden="true" />}
      action={
        query.data === undefined ? undefined : (
          <span className="text-muted-foreground text-xs tabular-nums">
            {t('count', { count: items.length, max: MAX_PARTNERS })}
          </span>
        )
      }
    >
      <div className="flex flex-col gap-4">
        {canEdit ? null : <p className="text-muted-foreground text-xs">{t('readOnly')}</p>}
        <PanelState data={query.data} error={query.error} onRetry={() => void query.refetch()}>
          {(data) =>
            data.items.length === 0 ? (
              <p className="text-muted-foreground text-sm">{t('empty')}</p>
            ) : (
              <ul className="flex flex-col divide-y">
                {data.items.map((partner) => (
                  <PartnerItem
                    key={partner.id}
                    partner={partner}
                    countryLabel={labelOf(partner.country)}
                    canEdit={canEdit}
                    onOpen={() => {
                      setOpen({ kind: 'form', partner });
                    }}
                    onRemove={() => {
                      setOpen({ kind: 'remove', partner });
                    }}
                  />
                ))}
              </ul>
            )
          }
        </PanelState>
        {canEdit && query.data !== undefined ? (
          full ? (
            <p className="text-muted-foreground text-xs">{t('limit', { max: MAX_PARTNERS })}</p>
          ) : (
            <Button
              variant="outline"
              size="sm"
              className="self-start max-sm:h-11"
              onClick={() => {
                setOpen({ kind: 'form', partner: null });
              }}
            >
              <PlusIcon aria-hidden="true" />
              {t('add')}
            </Button>
          )
        ) : null}
      </div>
      {open?.kind === 'form' ? (
        <PartnerDialog
          key={open.partner?.id ?? 'new'}
          partner={open.partner}
          canEdit={canEdit}
          countries={countries}
          currentYear={currentYear}
          onClose={close}
        />
      ) : null}
      {open?.kind === 'remove' ? (
        <RemovePartnerDialog partner={open.partner} onClose={close} />
      ) : null}
    </DetailSection>
  );
}
