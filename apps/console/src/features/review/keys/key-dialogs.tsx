'use client';

import { isApiRequestError } from '@pintell/api-client';
import type { RequirementKeyDefinition } from '@pintell/contracts';
import { Button } from '@pintell/ui';
import { PencilIcon, PlusIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';

import { useFeedback } from '@/components/feedback/use-feedback';

import {
  EMPTY_KEY_FORM,
  errorsFromApi,
  formFromDefinition,
  toCreateBody,
  toUpdateBody,
  type KeyFormErrors,
  type KeyFormValues,
} from './key-form';
import { KeyFormDialog } from './key-form-dialog';
import { KeyFormFields } from './key-form-fields';
import { useCreateKey, useUpdateKey } from './use-key-mutations';

/**
 * Refusals that belong to a field are shown there as well. On create, `conflict` means the
 * key is taken; on edit it means someone changed the key meanwhile, which the toast says.
 */
function useRefusal(setErrors: (errors: KeyFormErrors) => void, creating: boolean) {
  const { failed } = useFeedback();
  return (error: Error) => {
    if (creating && isApiRequestError(error) && error.code === 'conflict') {
      setErrors({ key: 'exists' });
      return;
    }
    if (isApiRequestError(error) && error.code === 'invalid' && error.fields.length > 0) {
      setErrors(errorsFromApi(error.fields));
    }
    failed(error);
  };
}

/** "New key": the create dialog with field errors from the contract schema and the API. */
export function CreateKeyButton() {
  const t = useTranslations('consoleReview.keys');
  const [open, setOpen] = useState(false);
  const [values, setValues] = useState<KeyFormValues>(EMPTY_KEY_FORM);
  const [errors, setErrors] = useState<KeyFormErrors>({});
  const create = useCreateKey();
  const refuse = useRefusal(setErrors, true);

  const close = (next: boolean) => {
    setOpen(next);
    if (!next) {
      setValues(EMPTY_KEY_FORM);
      setErrors({});
    }
  };

  return (
    <>
      <Button
        size="sm"
        onClick={() => {
          setOpen(true);
        }}
      >
        <PlusIcon aria-hidden="true" />
        {t('create.button')}
      </Button>
      <KeyFormDialog
        open={open}
        onOpenChange={close}
        title={t('create.title')}
        description={t('create.description')}
        submitLabel={t('create.submit')}
        pending={create.isPending}
        onSubmit={() => {
          const result = toCreateBody(values);
          if (result.kind !== 'ok') {
            setErrors(result.kind === 'invalid' ? result.errors : {});
            return;
          }
          setErrors({});
          create.mutate(result.body, {
            onSuccess: () => {
              close(false);
            },
            onError: refuse,
          });
        }}
      >
        <KeyFormFields
          mode="create"
          values={values}
          errors={errors}
          onChange={(patch) => {
            setValues((current) => ({ ...current, ...patch }));
          }}
        />
      </KeyFormDialog>
    </>
  );
}

/**
 * "Edit": labels, description, group and the active switch. A canonical key belongs to
 * Pintell, so only its active switch can change (the contract: deactivate, never delete).
 */
export function EditKeyButton({ definition }: { definition: RequirementKeyDefinition }) {
  const t = useTranslations('consoleReview.keys');
  const [open, setOpen] = useState(false);
  const [values, setValues] = useState<KeyFormValues>(() => formFromDefinition(definition));
  const [errors, setErrors] = useState<KeyFormErrors>({});
  const [unchanged, setUnchanged] = useState(false);
  const update = useUpdateKey(definition.key);
  const refuse = useRefusal(setErrors, false);

  const openDialog = () => {
    setValues(formFromDefinition(definition));
    setErrors({});
    setUnchanged(false);
    setOpen(true);
  };

  return (
    <>
      <Button
        variant="ghost"
        size="sm"
        aria-label={t('edit.label', { key: definition.key })}
        onClick={openDialog}
      >
        <PencilIcon aria-hidden="true" />
        {t('edit.button')}
      </Button>
      <KeyFormDialog
        open={open}
        onOpenChange={setOpen}
        title={t('edit.title', { key: definition.key })}
        description={definition.isCanonical ? t('form.canonicalNote') : t('edit.description')}
        submitLabel={t('edit.submit')}
        pending={update.isPending}
        notice={unchanged ? t('edit.unchanged') : null}
        onSubmit={() => {
          const result = toUpdateBody(definition, values);
          setUnchanged(result.kind === 'unchanged');
          if (result.kind !== 'ok') {
            setErrors(result.kind === 'invalid' ? result.errors : {});
            return;
          }
          setErrors({});
          update.mutate(result.body, {
            onSuccess: () => {
              setOpen(false);
            },
            onError: refuse,
          });
        }}
      >
        <KeyFormFields
          mode="edit"
          locked={definition.isCanonical}
          values={values}
          errors={errors}
          onChange={(patch) => {
            setUnchanged(false);
            setValues((current) => ({ ...current, ...patch }));
          }}
        />
      </KeyFormDialog>
    </>
  );
}
