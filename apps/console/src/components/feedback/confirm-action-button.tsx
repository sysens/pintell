'use client';

import { Button, type ButtonSize, type ButtonVariant } from '@pintell/ui';
import { useTranslations } from 'next-intl';
import { useState, type ReactNode } from 'react';

import { ConfirmDialog } from './confirm-dialog';

/**
 * The slice of a TanStack Query mutation this button drives. `useMutation()` results
 * satisfy it; tests pass a stub.
 */
export interface ConfirmableMutation<TVariables> {
  mutate: (variables: TVariables, options?: { onSuccess?: () => void }) => void;
  isPending: boolean;
}

export interface ConfirmActionButtonProps<TVariables> {
  mutation: ConfirmableMutation<TVariables>;
  variables: TVariables;
  label: string;
  icon?: ReactNode;
  variant?: ButtonVariant;
  size?: ButtonSize;
  disabled?: boolean;
  className?: string;
  title: string;
  description: ReactNode;
  /** Defaults to the button label. */
  confirmLabel?: string;
  destructive?: boolean;
}

/**
 * A button that asks before it acts. The mutation runs on confirm; the dialog closes when
 * it succeeds and stays open (next to the mutation's error toast) when it fails, so the
 * operator can retry or cancel.
 */
export function ConfirmActionButton<TVariables>({
  mutation,
  variables,
  label,
  icon,
  variant = 'outline',
  size = 'sm',
  disabled = false,
  className,
  title,
  description,
  confirmLabel,
  destructive = false,
}: ConfirmActionButtonProps<TVariables>) {
  const t = useTranslations();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button
        variant={variant}
        size={size}
        disabled={disabled}
        className={className}
        onClick={() => {
          setOpen(true);
        }}
      >
        {icon}
        {label}
      </Button>
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title={title}
        description={description}
        confirmLabel={confirmLabel ?? label}
        cancelLabel={t('common.action.cancel')}
        pendingLabel={t('consoleLayout.confirm.working')}
        pending={mutation.isPending}
        destructive={destructive}
        onConfirm={() => {
          mutation.mutate(variables, {
            onSuccess: () => {
              setOpen(false);
            },
          });
        }}
      />
    </>
  );
}
