'use client';

import type { ConsoleRole, ConsoleUser } from '@pintell/contracts';
import {
  Button,
  Checkbox,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Label,
} from '@pintell/ui';
import { LoaderCircleIcon, UserCogIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useId, useState } from 'react';

import { displayName, useModuleNames } from './access-labels';
import { orderModules } from './role-draft';
import {
  acknowledgementScope,
  SelfAccessWarning,
  SelfLockoutAlert,
  useAcknowledgement,
} from './self-access';
import { selfImpact, type OperatorRoles } from './self-impact';
import { useSetUserRoles, type AccessMutation, type RoleDiff } from './use-access-mutations';

interface ManageRolesProps {
  user: ConsoleUser;
  roles: readonly ConsoleRole[];
  operator: OperatorRoles;
}

/** The roles to add and remove to go from what the person holds to what is ticked. */
export function roleDiff(
  held: readonly string[],
  chosen: ReadonlySet<string>,
  roles: readonly ConsoleRole[],
): RoleDiff {
  return {
    add: roles.filter((role) => chosen.has(role.id) && !held.includes(role.id)).map((r) => r.id),
    remove: held.filter((roleId) => !chosen.has(roleId)),
  };
}

function ManageRolesForm({
  user,
  roles,
  operator,
  mutation,
  onDone,
}: ManageRolesProps & { mutation: AccessMutation<RoleDiff>; onDone: () => void }) {
  const t = useTranslations('consoleAccess.manage');
  const tCommon = useTranslations();
  const moduleNames = useModuleNames();
  const baseId = useId();
  const held = user.roles.map((role) => role.id);
  const [chosen, setChosen] = useState<ReadonlySet<string>>(() => new Set(held));
  const diff = roleDiff(held, chosen, roles);
  const changed = diff.add.length > 0 || diff.remove.length > 0;
  const impact = selfImpact(operator, roles, {
    kind: 'setRoles',
    userId: user.id,
    before: held,
    after: [...chosen],
  });
  const [acknowledged, setAcknowledged] = useAcknowledgement(acknowledgementScope(true, impact));
  const blocked = impact.affectsSelf && !acknowledged;
  const modulesAfter = orderModules(
    roles.filter((role) => chosen.has(role.id)).flatMap((role) => role.modules),
  );
  const toggle = (roleId: string, on: boolean) => {
    setChosen((current) => {
      const next = new Set(current);
      if (on) {
        next.add(roleId);
      } else {
        next.delete(roleId);
      }
      return next;
    });
  };

  return (
    <form
      className="grid gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        if (changed && !blocked && !mutation.isPending) {
          mutation.mutate(diff, { onSuccess: onDone });
        }
      }}
    >
      <DialogHeader>
        <DialogTitle>{t('title', { name: displayName(user) })}</DialogTitle>
        <DialogDescription>{t('description')}</DialogDescription>
      </DialogHeader>
      <fieldset className="flex flex-col gap-2" disabled={mutation.isPending}>
        <legend className="mb-2 text-sm font-semibold">{t('rolesLegend')}</legend>
        {roles.length === 0 ? (
          <p className="text-muted-foreground text-sm">{t('noRoles')}</p>
        ) : (
          <ul className="flex max-h-72 flex-col gap-2 overflow-y-auto rounded-md border p-3">
            {roles.map((role) => {
              const id = `${baseId}-${role.id}`;
              return (
                <li key={role.id} className="flex items-start gap-2">
                  <Checkbox
                    id={id}
                    className="mt-0.5"
                    checked={chosen.has(role.id)}
                    onCheckedChange={(state) => {
                      toggle(role.id, state === true);
                    }}
                  />
                  <Label htmlFor={id} className="flex flex-col items-start gap-0.5 font-normal">
                    <span className="font-semibold">{role.name}</span>
                    <span className="text-muted-foreground text-xs">
                      {role.modules.length === 0
                        ? tCommon('consoleAccess.roles.noModules')
                        : moduleNames(role.modules)}
                    </span>
                  </Label>
                </li>
              );
            })}
          </ul>
        )}
      </fieldset>
      <p className="text-sm" aria-live="polite">
        {user.isSuperAdmin
          ? t('previewSuperAdmin')
          : modulesAfter.length === 0
            ? t('previewNone')
            : t('preview', { modules: moduleNames(modulesAfter) })}
      </p>
      {impact.affectsSelf ? (
        <SelfAccessWarning
          impact={impact}
          acknowledged={acknowledged}
          onAcknowledgedChange={setAcknowledged}
        />
      ) : null}
      <SelfLockoutAlert error={mutation.error} />
      <DialogFooter>
        <Button variant="outline" disabled={mutation.isPending} onClick={onDone}>
          {tCommon('common.action.cancel')}
        </Button>
        <Button type="submit" disabled={!changed || blocked || mutation.isPending}>
          {mutation.isPending ? (
            <>
              <LoaderCircleIcon className="animate-spin" aria-hidden="true" />
              {tCommon('consoleLayout.confirm.working')}
            </>
          ) : (
            t('save')
          )}
        </Button>
      </DialogFooter>
    </form>
  );
}

/** "Manage roles" for one person: a checkbox per role, saved as the difference. */
export function ManageRolesButton({ user, roles, operator }: ManageRolesProps) {
  const t = useTranslations('consoleAccess.users');
  const [open, setOpen] = useState(false);
  const mutation = useSetUserRoles(user);
  return (
    <>
      <Button
        variant="ghost"
        size="sm"
        aria-label={t('manageLabel', { name: displayName(user) })}
        onClick={() => {
          mutation.reset();
          setOpen(true);
        }}
      >
        <UserCogIcon aria-hidden="true" />
        {t('manageRoles')}
      </Button>
      <Dialog
        open={open}
        onOpenChange={(next) => {
          if (!mutation.isPending) {
            setOpen(next);
          }
        }}
      >
        <DialogContent className="sm:max-w-lg">
          <ManageRolesForm
            user={user}
            roles={roles}
            operator={operator}
            mutation={mutation}
            onDone={() => {
              setOpen(false);
            }}
          />
        </DialogContent>
      </Dialog>
    </>
  );
}
