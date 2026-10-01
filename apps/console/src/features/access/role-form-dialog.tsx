'use client';

import type { ConsoleRole } from '@pintell/contracts';
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Input,
  Label,
  Textarea,
  type ButtonVariant,
} from '@pintell/ui';
import { LoaderCircleIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useId, useState, type ReactNode } from 'react';

import { ModulePicker } from './module-picker';
import { draftFromRole, roleDraftResult, type RoleDraft } from './role-draft';
import {
  acknowledgementScope,
  SelfAccessWarning,
  SelfLockoutAlert,
  useAcknowledgement,
} from './self-access';
import { NO_SELF_IMPACT, selfImpact, type OperatorRoles } from './self-impact';
import { useSaveRole } from './use-access-mutations';

interface RoleFormProps {
  role: ConsoleRole | null;
  operator: OperatorRoles;
  roles: readonly ConsoleRole[];
  save: ReturnType<typeof useSaveRole>;
  onDone: () => void;
}

/** Mounted per opening (dialog content unmounts when closed), so each opening starts fresh. */
function RoleForm({ role, operator, roles, save, onDone }: RoleFormProps) {
  const t = useTranslations('consoleAccess.form');
  const tCommon = useTranslations();
  const nameId = useId();
  const descriptionId = useId();
  const nameHintId = useId();
  const descriptionHintId = useId();
  const [draft, setDraft] = useState<RoleDraft>(() => draftFromRole(role));
  const [submitted, setSubmitted] = useState(false);
  const result = roleDraftResult(draft, role);
  const impact =
    role === null || result.kind !== 'update' || result.body.modules === undefined
      ? NO_SELF_IMPACT
      : selfImpact(operator, roles, {
          kind: 'updateModules',
          roleId: role.id,
          modules: result.body.modules,
        });
  const [acknowledged, setAcknowledged] = useAcknowledgement(acknowledgementScope(true, impact));
  const blocked = impact.affectsSelf && !acknowledged;
  const nameInvalid = submitted && result.kind === 'invalid' && result.name;
  const descriptionInvalid = submitted && result.kind === 'invalid' && result.description;
  const update = (patch: Partial<RoleDraft>) => {
    setDraft((current) => ({ ...current, ...patch }));
  };

  return (
    <form
      className="grid gap-4"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        setSubmitted(true);
        if (save.isPending || blocked) {
          return;
        }
        if (result.kind === 'create') {
          save.mutate({ kind: 'create', body: result.body }, { onSuccess: onDone });
        } else if (result.kind === 'update' && role !== null) {
          save.mutate({ kind: 'update', id: role.id, body: result.body }, { onSuccess: onDone });
        }
      }}
    >
      <DialogHeader>
        <DialogTitle>
          {role === null ? t('createTitle') : t('editTitle', { name: role.name })}
        </DialogTitle>
        <DialogDescription>{t('lead')}</DialogDescription>
      </DialogHeader>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={nameId}>{t('name')}</Label>
        <Input
          id={nameId}
          value={draft.name}
          autoComplete="off"
          required
          aria-invalid={nameInvalid}
          aria-describedby={nameInvalid ? nameHintId : undefined}
          className="h-8"
          onChange={(event) => {
            update({ name: event.target.value });
          }}
        />
        {nameInvalid ? (
          <p id={nameHintId} className="text-destructive text-xs">
            {t('nameInvalid')}
          </p>
        ) : null}
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={descriptionId}>{t('description')}</Label>
        <Textarea
          id={descriptionId}
          value={draft.description}
          rows={2}
          aria-invalid={descriptionInvalid}
          aria-describedby={descriptionHintId}
          onChange={(event) => {
            update({ description: event.target.value });
          }}
        />
        <p
          id={descriptionHintId}
          className={
            descriptionInvalid ? 'text-destructive text-xs' : 'text-muted-foreground text-xs'
          }
        >
          {descriptionInvalid ? t('descriptionInvalid') : t('descriptionHint')}
        </p>
      </div>
      <ModulePicker
        value={draft.modules}
        onChange={(modules) => {
          update({ modules });
        }}
      />
      {impact.affectsSelf ? (
        <SelfAccessWarning
          impact={impact}
          acknowledged={acknowledged}
          onAcknowledgedChange={setAcknowledged}
        />
      ) : null}
      <SelfLockoutAlert error={save.error} />
      <DialogFooter>
        <Button variant="outline" disabled={save.isPending} onClick={onDone}>
          {tCommon('common.action.cancel')}
        </Button>
        <Button type="submit" disabled={save.isPending || result.kind === 'unchanged' || blocked}>
          {save.isPending ? (
            <>
              <LoaderCircleIcon className="animate-spin" aria-hidden="true" />
              {tCommon('consoleLayout.confirm.working')}
            </>
          ) : role === null ? (
            t('create')
          ) : (
            t('save')
          )}
        </Button>
      </DialogFooter>
    </form>
  );
}

/** A button opening the create (role null) or edit dialog of a console role. */
export function RoleFormButton({
  role,
  operator,
  roles,
  label,
  ariaLabel,
  icon,
  variant = 'outline',
}: {
  role: ConsoleRole | null;
  operator: OperatorRoles;
  roles: readonly ConsoleRole[];
  label: string;
  ariaLabel?: string;
  icon?: ReactNode;
  variant?: ButtonVariant;
}) {
  const [open, setOpen] = useState(false);
  const save = useSaveRole();
  return (
    <>
      <Button
        variant={variant}
        size="sm"
        aria-label={ariaLabel}
        onClick={() => {
          save.reset();
          setOpen(true);
        }}
      >
        {icon}
        {label}
      </Button>
      <Dialog
        open={open}
        onOpenChange={(next) => {
          if (!save.isPending) {
            setOpen(next);
          }
        }}
      >
        <DialogContent className="sm:max-w-2xl">
          <RoleForm
            role={role}
            operator={operator}
            roles={roles}
            save={save}
            onDone={() => {
              setOpen(false);
            }}
          />
        </DialogContent>
      </Dialog>
    </>
  );
}
