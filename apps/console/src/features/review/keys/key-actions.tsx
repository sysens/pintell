'use client';

import type { RequirementKeyDefinition } from '@pintell/contracts';
import { Button, Skeleton } from '@pintell/ui';
import { MergeIcon, Trash2Icon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useId, useState } from 'react';

import { ConfirmActionButton } from '@/components/feedback/confirm-action-button';
import { ConfirmDialog } from '@/components/feedback/confirm-dialog';
import { QueryError } from '@/components/feedback/query-error';

import { KeyOptionList } from '../shared/key-combobox';
import { useKeyLabel, useRequirementVocabulary } from '../shared/use-requirement-keys';
import { EditKeyButton } from './key-dialogs';
import { useDeleteKey, useMergeKey } from './use-key-mutations';

function MergeTargetPicker({
  source,
  value,
  onChange,
}: {
  source: RequirementKeyDefinition;
  value: string | undefined;
  onChange: (key: string | undefined) => void;
}) {
  const t = useTranslations('consoleReview.keys.merge');
  const keyLabel = useKeyLabel();
  const labelId = useId();
  const vocabulary = useRequirementVocabulary();
  if (vocabulary.data === undefined) {
    return vocabulary.isError ? (
      <QueryError error={vocabulary.error} onRetry={() => void vocabulary.refetch()} />
    ) : (
      <Skeleton className="h-48" />
    );
  }
  const targets = vocabulary.data.items.filter((entry) => entry.key !== source.key);
  const target = targets.find((entry) => entry.key === value);
  return (
    <div className="flex flex-col gap-2">
      <p id={labelId} className="text-sm font-semibold">
        {t('target')}
      </p>
      <div role="group" aria-labelledby={labelId} className="rounded-md border">
        <KeyOptionList keys={targets} value={value} onSelect={onChange} />
      </div>
      <p className="text-muted-foreground text-xs">{t('targetHint')}</p>
      <p role="status" className="text-sm font-semibold">
        {target === undefined
          ? t('choose')
          : t('moves', { count: source.usage, target: keyLabel(target.key, target.labels) })}
      </p>
    </div>
  );
}

/**
 * "Merge into…": re-files every requirement of a non-canonical key (typically an `other:`
 * key awaiting promotion) under a vocabulary key, then deletes it.
 */
export function MergeKeyButton({ definition }: { definition: RequirementKeyDefinition }) {
  const t = useTranslations('consoleReview.keys.merge');
  const tAll = useTranslations();
  const [open, setOpen] = useState(false);
  const [target, setTarget] = useState<string | undefined>(undefined);
  const merge = useMergeKey(definition.key);
  return (
    <>
      <Button
        variant="ghost"
        size="sm"
        aria-label={t('label', { key: definition.key })}
        onClick={() => {
          setTarget(undefined);
          setOpen(true);
        }}
      >
        <MergeIcon aria-hidden="true" />
        {t('button')}
      </Button>
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title={t('title', { key: definition.key })}
        description={t('body', { key: definition.key })}
        confirmLabel={t('submit')}
        cancelLabel={tAll('common.action.cancel')}
        pendingLabel={tAll('consoleLayout.confirm.working')}
        pending={merge.isPending}
        destructive
        confirmDisabled={target === undefined}
        onConfirm={() => {
          if (target !== undefined) {
            merge.mutate(
              { into: target },
              {
                onSuccess: () => {
                  setOpen(false);
                },
              },
            );
          }
        }}
      >
        {open ? (
          <MergeTargetPicker source={definition} value={target} onChange={setTarget} />
        ) : null}
      </ConfirmDialog>
    </>
  );
}

/** Deletes an unused, non-canonical key after asking. */
function DeleteKeyButton({ definition }: { definition: RequirementKeyDefinition }) {
  const t = useTranslations('consoleReview.keys.remove');
  const remove = useDeleteKey(definition.key);
  return (
    <ConfirmActionButton
      mutation={remove}
      variables={undefined}
      variant="ghost"
      className="text-destructive"
      icon={<Trash2Icon aria-hidden="true" />}
      label={t('button')}
      title={t('title', { key: definition.key })}
      description={t('body')}
      destructive
    />
  );
}

/**
 * What an operator may do with a key: edit it (canonical keys: the active switch only),
 * merge a non-canonical key into another, delete a non-canonical key nothing uses.
 */
export function KeyActions({ definition }: { definition: RequirementKeyDefinition }) {
  return (
    <div className="flex flex-wrap justify-end gap-1">
      <EditKeyButton definition={definition} />
      {definition.isCanonical ? null : <MergeKeyButton definition={definition} />}
      {definition.isCanonical || definition.usage > 0 ? null : (
        <DeleteKeyButton definition={definition} />
      )}
    </div>
  );
}
