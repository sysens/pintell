'use client';

import { REQUIREMENT_GROUPS } from '@pintell/contracts';
import {
  Input,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Switch,
  Textarea,
} from '@pintell/ui';
import { useTranslations } from 'next-intl';
import { useId } from 'react';

import { LabelledField } from '../shared/labelled-field';
import type { KeyFormErrors, KeyFormField, KeyFormValues } from './key-form';

function labelPatch(field: 'en' | 'uz' | 'ru', value: string): Partial<KeyFormValues> {
  switch (field) {
    case 'en':
      return { en: value };
    case 'uz':
      return { uz: value };
    case 'ru':
      return { ru: value };
  }
}

/**
 * The fields of a vocabulary key. `mode="edit"` fixes the key itself; `locked` (canonical
 * keys) leaves only the active switch editable.
 */
export function KeyFormFields({
  values,
  errors,
  onChange,
  mode,
  locked = false,
}: {
  values: KeyFormValues;
  errors: KeyFormErrors;
  onChange: (patch: Partial<KeyFormValues>) => void;
  mode: 'create' | 'edit';
  locked?: boolean;
}) {
  const t = useTranslations('consoleReview.keys.form');
  const tGroup = useTranslations('enums.requirementGroup');
  const activeId = useId();
  const errorText = (field: KeyFormField): string | undefined => {
    const issue = errors[field];
    return issue === undefined ? undefined : t(`error.${issue}`);
  };
  const text = (field: 'en' | 'uz' | 'ru', label: string) => (
    <LabelledField label={label} error={errorText(field)}>
      {({ id, describedBy }) => (
        <Input
          id={id}
          value={values[field]}
          disabled={locked}
          aria-invalid={errors[field] !== undefined}
          aria-describedby={describedBy}
          onChange={(event) => {
            onChange(labelPatch(field, event.target.value));
          }}
        />
      )}
    </LabelledField>
  );

  return (
    <div className="grid gap-4">
      {mode === 'create' ? (
        <LabelledField label={t('key')} hint={t('keyHint')} error={errorText('key')}>
          {({ id, describedBy }) => (
            <Input
              id={id}
              value={values.key}
              maxLength={57}
              autoComplete="off"
              spellCheck={false}
              className="font-mono"
              aria-invalid={errors.key !== undefined}
              aria-describedby={describedBy}
              onChange={(event) => {
                onChange({ key: event.target.value });
              }}
            />
          )}
        </LabelledField>
      ) : null}
      <div className="grid gap-4 sm:grid-cols-3">
        {text('en', t('labelEn'))}
        {text('uz', t('labelUz'))}
        {text('ru', t('labelRu'))}
      </div>
      <LabelledField
        label={t('description')}
        hint={t('descriptionHint')}
        error={errorText('description')}
      >
        {({ id, describedBy }) => (
          <Textarea
            id={id}
            value={values.description}
            rows={3}
            maxLength={1000}
            disabled={locked}
            aria-invalid={errors.description !== undefined}
            aria-describedby={describedBy}
            onChange={(event) => {
              onChange({ description: event.target.value });
            }}
          />
        )}
      </LabelledField>
      <LabelledField label={t('group')} error={errorText('group')}>
        {({ id, describedBy }) => (
          <Select
            value={values.group}
            disabled={locked}
            onValueChange={(next) => {
              const group = REQUIREMENT_GROUPS.find((value) => value === next);
              if (group !== undefined) {
                onChange({ group });
              }
            }}
          >
            <SelectTrigger id={id} aria-describedby={describedBy} className="w-full sm:w-64">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {REQUIREMENT_GROUPS.map((group) => (
                <SelectItem key={group} value={group}>
                  {tGroup(group)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
      </LabelledField>
      {mode === 'edit' ? (
        <div className="flex items-start gap-3">
          <Switch
            id={activeId}
            checked={values.active}
            onCheckedChange={(active) => {
              onChange({ active });
            }}
          />
          <div className="flex flex-col gap-0.5">
            <Label htmlFor={activeId}>{t('active')}</Label>
            <p className="text-muted-foreground text-xs">{t('activeHint')}</p>
          </div>
        </div>
      ) : null}
    </div>
  );
}
