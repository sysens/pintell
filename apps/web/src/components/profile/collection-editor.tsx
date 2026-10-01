'use client';

import type { AccountType, ProfileCollectionSpec } from '@pintell/contracts';
import { Button } from '@pintell/ui';
import { PlusIcon, Trash2Icon } from 'lucide-react';
import { useMessages, useTranslations } from 'next-intl';
import { useFieldArray, useFormContext, useWatch } from 'react-hook-form';

import { DetailSection } from '@/components/market/detail-section';
import { profileAnchor } from '@/lib/profile/anchors';
import { isProfileEntity } from '@/lib/profile/entities';
import { COLLECTION_STATES, emptyRow, type ProfileFormValues } from '@/lib/profile/form';

import { ProfileField } from './profile-field';
import { useProfileLabels } from './use-profile-labels';

/**
 * One record collection, with its three states offered explicitly: "not
 * declared" leaves the question open (verdicts stay unknown), "we have none"
 * is a real answer (a count can fail), and rows are the records themselves.
 */
export function CollectionEditor({
  spec,
  accountType,
  disabled,
}: {
  spec: ProfileCollectionSpec;
  accountType: AccountType;
  disabled: boolean;
}) {
  const t = useTranslations('webProfile.collections');
  const expert = useTranslations('webProfile.expert');
  const messages = useMessages();
  const { options } = useProfileLabels(accountType);
  const { control, register, formState } = useFormContext<ProfileFormValues>();
  const rows = useFieldArray({ control, name: `collections.${spec.entity}.rows` });
  const state = useWatch({ control, name: `collections.${spec.entity}.state` });
  const stateError = formState.errors.collections?.[spec.entity]?.state?.message;
  const entity = isProfileEntity(spec.entity) ? spec.entity : null;
  const title = entity === null ? spec.entity : t(`${entity}.title`);
  const anchor = profileAnchor.collection(spec.entity);
  const labels: Readonly<Record<string, string>> =
    entity === null ? {} : messages.webProfile.recordField[entity];

  return (
    <DetailSection
      id={anchor}
      title={title}
      description={
        entity === null
          ? undefined
          : entity === 'certificates' && accountType === 'expert'
            ? expert('certificatesHint')
            : t(`${entity}.hint`)
      }
    >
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
              <fieldset
                key={row.id}
                className="bg-muted/30 flex flex-col gap-3 rounded-md border p-3 sm:p-4"
                disabled={disabled}
              >
                <legend className="text-muted-foreground px-1 text-xs font-semibold tracking-[0.04em] uppercase">
                  {t('row', { number: index + 1 })}
                </legend>
                <div className="grid gap-3 @lg:grid-cols-2 @3xl:grid-cols-3">
                  {spec.fields.map((field) => (
                    <ProfileField
                      key={field.key}
                      base={`collections.${spec.entity}.rows.${index}.${field.key}`}
                      kind={field.kind}
                      id={`${anchor}-${String(index)}-${field.key}`}
                      label={labels[field.key] ?? field.key}
                      options={options(field)}
                      disabled={disabled}
                    />
                  ))}
                </div>
                {disabled ? null : (
                  <Button
                    variant="ghost"
                    size="sm"
                    className="self-start"
                    onClick={() => {
                      rows.remove(index);
                    }}
                  >
                    <Trash2Icon aria-hidden="true" />
                    {t('removeRow', { number: index + 1 })}
                  </Button>
                )}
              </fieldset>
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
    </DetailSection>
  );
}
