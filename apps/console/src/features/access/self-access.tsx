'use client';

import { Alert, AlertDescription, AlertTitle, Checkbox, Label } from '@pintell/ui';
import { CircleAlertIcon, TriangleAlertIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useId, useState, type ReactNode } from 'react';

import { ConfirmDialog } from '@/components/feedback/confirm-dialog';
import { useErrorText } from '@/components/feedback/use-feedback';
import { describeError } from '@/lib/api/errors';
import { useConsoleAccess } from '@/lib/access/context';

import { useModuleNames } from './access-labels';
import type { SelfImpact } from './self-impact';

/** The API's answers to a change that would lock the operator out of their own access. */
export function isSelfLockout(error: Error): boolean {
  const { code } = describeError(error);
  return code === 'self_access_locked' || code === 'self_delete';
}

/** What the operator loses, and the acknowledgement they must tick before confirming. */
export function SelfAccessWarning({
  impact,
  acknowledged,
  onAcknowledgedChange,
}: {
  impact: SelfImpact;
  acknowledged: boolean;
  onAcknowledgedChange: (acknowledged: boolean) => void;
}) {
  const t = useTranslations('consoleAccess.self');
  const { isSuperAdmin } = useConsoleAccess();
  const moduleNames = useModuleNames();
  const checkboxId = useId();
  return (
    <Alert variant="warning">
      <TriangleAlertIcon aria-hidden="true" />
      <AlertTitle>{t('title')}</AlertTitle>
      <AlertDescription className="text-foreground">
        <p>
          {impact.lostModules.length === 0
            ? t('keep')
            : t('lose', { modules: moduleNames(impact.lostModules) })}
        </p>
        {isSuperAdmin ? <p className="text-muted-foreground">{t('superAdmin')}</p> : null}
        <div className="mt-1 flex items-center gap-2">
          <Checkbox
            id={checkboxId}
            checked={acknowledged}
            onCheckedChange={(state) => {
              onAcknowledgedChange(state === true);
            }}
          />
          <Label htmlFor={checkboxId} className="font-semibold">
            {t('acknowledge')}
          </Label>
        </div>
      </AlertDescription>
    </Alert>
  );
}

/** A self-lockout refusal shown inside the dialog, next to the toast, so the reason stays. */
export function SelfLockoutAlert({ error }: { error: Error | null }) {
  const t = useTranslations('consoleAccess.self');
  const errorText = useErrorText();
  if (error === null || !isSelfLockout(error)) {
    return null;
  }
  const { message, reference } = errorText(error);
  return (
    <Alert variant="destructive" role="alert">
      <CircleAlertIcon aria-hidden="true" />
      <AlertTitle>{t('refused')}</AlertTitle>
      <AlertDescription className="text-foreground">
        <p>{message}</p>
        {reference === null ? null : <p className="text-muted-foreground text-xs">{reference}</p>}
      </AlertDescription>
    </Alert>
  );
}

/** Identifies what was acknowledged: the dialog opening and the sections it would take. */
export function acknowledgementScope(open: boolean, impact: SelfImpact): string {
  return open && impact.affectsSelf ? `self:${impact.lostModules.join(',')}` : 'none';
}

/**
 * An acknowledgement that is cleared whenever its scope changes: when the dialog closes
 * (the next opening asks again) or when the change would take different sections.
 */
export function useAcknowledgement(scope: string): [boolean, (acknowledged: boolean) => void] {
  const [acknowledged, setAcknowledged] = useState(false);
  const [acknowledgedScope, setAcknowledgedScope] = useState(scope);
  if (scope !== acknowledgedScope) {
    setAcknowledgedScope(scope);
    setAcknowledged(false);
  }
  return [acknowledged, setAcknowledged];
}

export interface AccessConfirmDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  confirmLabel: string;
  impact: SelfImpact;
  pending: boolean;
  error: Error | null;
  onConfirm: () => void;
  children?: ReactNode;
}

/**
 * Confirmation of a destructive access change. When the change touches the operator's own
 * access it says what they lose and stays disabled until they acknowledge it; a
 * self-lockout refusal from the API is shown in place and the dialog stays open.
 */
export function AccessConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel,
  impact,
  pending,
  error,
  onConfirm,
  children,
}: AccessConfirmDialogProps) {
  const t = useTranslations();
  const [acknowledged, setAcknowledged] = useAcknowledgement(acknowledgementScope(open, impact));
  return (
    <ConfirmDialog
      open={open}
      onOpenChange={onOpenChange}
      title={title}
      description={description}
      confirmLabel={confirmLabel}
      cancelLabel={t('common.action.cancel')}
      pendingLabel={t('consoleLayout.confirm.working')}
      pending={pending}
      destructive
      confirmDisabled={impact.affectsSelf && !acknowledged}
      onConfirm={onConfirm}
    >
      {children}
      {impact.affectsSelf ? (
        <SelfAccessWarning
          impact={impact}
          acknowledged={acknowledged}
          onAcknowledgedChange={setAcknowledged}
        />
      ) : null}
      <SelfLockoutAlert error={error} />
    </ConfirmDialog>
  );
}
