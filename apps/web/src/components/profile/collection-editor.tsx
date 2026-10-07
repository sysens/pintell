'use client';

import type { AccountType, ProfileCollectionSpec } from '@pintell/contracts';
import { Button } from '@pintell/ui';
import { PlusIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import { useFieldArray, useFormContext, useWatch } from 'react-hook-form';

import { DetailSection } from '@/components/market/detail-section';
import { profileAnchor } from '@/lib/profile/anchors';
import { isProfileEntity } from '@/lib/profile/entities';
import { type CapabilityFormValues, COLLECTION_STATES, emptyRow } from '@/lib/profile/form';

import { PriorityBadge } from './priority-badge';
import { RecordRow } from './record-row';

/**
 * One record collection, with its three states offered explicitly: "not
 * declared" leaves the question open (verdicts stay unknown), "we have none"
 * is a real answer (a count can fail), and rows are the records themselves.
 * `embedded` draws it inside an M3 section rather than as a card of its own;
 * `anchorPrefix` keeps its element ids unique when a second capability
 * editor (a JV partner's) is on the same page.
 */
export function CollectionEditor({
  spec,
  accountType,
  disabled,
  embedded = false,
  anchorPrefix = '',
}: {
  spec: ProfileCollectionSpec;
  accountType: AccountType;
  disabled: boolean;
  embedded?: boolean;
  anchorPrefix?: string;
}) {
  const t = useTranslations('webProfile.collections');
  const expert = useTranslations('webProfile.expert');
  const { control, register, formState } = useFormContext<CapabilityFormValues>();
  const rows = useFieldArray({ control, name: `collections.${spec.entity}.rows` });
  const state = useWatch({ control, name: `collections.${spec.entity}.state` });
  const stateError = formState.errors.collections?.[spec.entity]?.state?.message;
  const entity = isProfileEntity(spec.entity) ? spec.entity : null;
  const title = entity === null ? spec.entity : t(`${entity}.title`);
  const anchor = `${anchorPrefix}${profileAnchor.collection(spec.entity)}`;
  const hint =
    entity === null
      ? undefined
      : entity === 'certificates' && accountType === 'expert'
        ? expert('certificatesHint')
        : t(`${entity}.hint`);

  const body: ReactNode = (
    <div className="flex flex-col gap-4">
      <fieldset className="grid gap-2 sm:grid-cols-3" disabled={disabled}>
        <legend className="sr-only">{t('stateLegend', { collection: title })}</legend>
        {COLLECTION_STATES.map((option) => (
          <label
            key={option}
            className="has-[:checked]:border-foreground has-[:checked]:bg-muted/50 has-[:focus-visible]:ring-ring hover:border-border-strong flex min-h-11 cursor-pointer items-center gap-2.5 rounded-md border px-3 py-2 text-sm transition-colors duration-150 has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-60 has-[:focus-visible]:ring-2"
          >
            <input
              type="radio"
              value={option}
              {...register(`collections.${spec.entity}.state`)}
              className="accent-foreground size-4 shrink-0"
            />
            <span className="font-medium">{t(`state.${option}`)}</span>
          </label>
        ))}
      </fieldset>
      {stateError === undefined ? null : (
        <p className="text-destructive-foreground text-xs">{t('rowsRequired')}</p>
      )}
      {state === 'rows' ? (
        <div className="flex flex-col gap-3">
          {rows.fields.map((row, index) => (
            <RecordRow
              key={row.id}
              spec={spec}
              index={index}
              anchor={anchor}
              accountType={accountType}
              disabled={disabled}
              onRemove={() => {
                rows.remove(index);
              }}
            />
          ))}
          {disabled ? null : (
            <Button
              variant="outline"
              size="sm"
              className="self-start"
              onClick={() => {
                rows.append(emptyRow(spec.entity));
              }}
            >
              <PlusIcon aria-hidden="true" />
              {t('addRow')}
            </Button>
          )}
        </div>
      ) : null}
    </div>
  );

  if (!embedded) {
    return (
      <DetailSection id={anchor} title={title} description={hint}>
        {body}
      </DetailSection>
    );
  }
  return (
    <section
      id={anchor}
      aria-labelledby={`${anchor}-title`}
      className="flex scroll-mt-24 flex-col gap-3 border-t pt-5 first:border-t-0 first:pt-0"
    >
      <div className="flex flex-col gap-0.5">
        <div className="flex flex-wrap items-center gap-2">
          <h3 id={`${anchor}-title`} className="text-heading text-sm font-semibold">
            {title}
          </h3>
          {spec.priority === undefined ? null : <PriorityBadge priority={spec.priority} />}
        </div>
        {hint === undefined ? null : <p className="text-muted-foreground text-xs">{hint}</p>}
      </div>
      {body}
    </section>
  );
}
