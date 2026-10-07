'use client';

import { type AccountType, EVIDENCE_FIELD, type ProfileCollectionSpec } from '@pintell/contracts';
import { Button } from '@pintell/ui';
import { Trash2Icon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useFormContext, useWatch } from 'react-hook-form';

import { listEntries } from '@/lib/profile/fields';
import type { CapabilityFormValues } from '@/lib/profile/form';

import { ProfileField } from './profile-field';
import { EvidenceStatus } from './scalar-evidence';
import { useProfileLabels } from './use-profile-labels';

/** Whether a row's record is verified: it names at least one evidence document. */
function RowEvidence({ entity, index }: { entity: string; index: number }) {
  const { control } = useFormContext<CapabilityFormValues>();
  const ids = useWatch({
    control,
    name: `collections.${entity}.rows.${index}.${EVIDENCE_FIELD}.value`,
  });
  return <EvidenceStatus verified={listEntries(ids).length > 0} />;
}

/**
 * One record of a collection: its fields in a grid, a field's priority shown
 * where it differs from the collection's own (a required project with a
 * recommended contract form), and, for records that take documents
 * (projects, turnover years, registrations, certificates), whether the
 * record is verified.
 */
export function RecordRow({
  spec,
  index,
  anchor,
  accountType,
  disabled,
  onRemove,
}: {
  spec: ProfileCollectionSpec;
  index: number;
  anchor: string;
  accountType: AccountType;
  disabled: boolean;
  onRemove: () => void;
}) {
  const t = useTranslations('webProfile.collections');
  const { recordField, options } = useProfileLabels(accountType);
  const verifiable = spec.fields.some((field) => field.key === EVIDENCE_FIELD);
  return (
    <fieldset
      className="bg-muted/30 flex flex-col gap-3 rounded-md border p-3 sm:p-4"
      disabled={disabled}
    >
      <legend className="text-muted-foreground px-1 text-xs font-semibold tracking-[0.04em] uppercase">
        {t('row', { number: index + 1 })}
      </legend>
      {verifiable ? <RowEvidence entity={spec.entity} index={index} /> : null}
      <div className="grid gap-3 @lg:grid-cols-2 @3xl:grid-cols-3">
        {spec.fields.map((field) => (
          <ProfileField
            key={field.key}
            base={`collections.${spec.entity}.rows.${index}.${field.key}`}
            kind={field.kind}
            id={`${anchor}-${String(index)}-${field.key}`}
            label={recordField(spec.entity, field.key)}
            options={options(field)}
            vocabulary={field.vocabulary}
            priority={field.priority === spec.priority ? undefined : field.priority}
            disabled={disabled}
          />
        ))}
      </div>
      {disabled ? null : (
        <Button variant="ghost" size="sm" className="self-start" onClick={onRemove}>
          <Trash2Icon aria-hidden="true" />
          {t('removeRow', { number: index + 1 })}
        </Button>
      )}
    </fieldset>
  );
}
