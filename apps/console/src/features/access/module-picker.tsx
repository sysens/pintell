'use client';

import { CONSOLE_MODULES, type ConsoleModule } from '@pintell/contracts';
import { Button, Checkbox, Label } from '@pintell/ui';
import { useTranslations } from 'next-intl';
import { useId } from 'react';

import { orderModules } from './role-draft';

/** The sections of a role as a checkbox grid, with select all / none. */
export function ModulePicker({
  value,
  onChange,
  disabled = false,
}: {
  value: readonly ConsoleModule[];
  onChange: (modules: ConsoleModule[]) => void;
  disabled?: boolean;
}) {
  const t = useTranslations('consoleAccess.form');
  const tModule = useTranslations('enums.consoleModule');
  const baseId = useId();
  const chosen = new Set(value);
  const toggle = (module: ConsoleModule, on: boolean) => {
    const next = new Set(chosen);
    if (on) {
      next.add(module);
    } else {
      next.delete(module);
    }
    onChange(orderModules(next));
  };

  return (
    <fieldset className="flex flex-col gap-2" disabled={disabled}>
      <legend className="mb-2 text-sm font-semibold">{t('modules')}</legend>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-muted-foreground text-xs tabular-nums" aria-live="polite">
          {t('modulesCount', { selected: chosen.size, total: CONSOLE_MODULES.length })}
        </span>
        <div className="flex items-center gap-1">
          <Button
            variant="ghost"
            size="sm"
            disabled={chosen.size === CONSOLE_MODULES.length}
            onClick={() => {
              onChange([...CONSOLE_MODULES]);
            }}
          >
            {t('selectAll')}
          </Button>
          <Button
            variant="ghost"
            size="sm"
            disabled={chosen.size === 0}
            onClick={() => {
              onChange([]);
            }}
          >
            {t('selectNone')}
          </Button>
        </div>
      </div>
      <ul className="grid gap-x-4 gap-y-2 rounded-md border p-3 sm:grid-cols-2 lg:grid-cols-3">
        {CONSOLE_MODULES.map((module) => {
          const id = `${baseId}-${module}`;
          return (
            <li key={module} className="flex items-center gap-2">
              <Checkbox
                id={id}
                checked={chosen.has(module)}
                onCheckedChange={(state) => {
                  toggle(module, state === true);
                }}
              />
              <Label htmlFor={id} className="font-normal">
                {tModule(module)}
              </Label>
            </li>
          );
        })}
      </ul>
    </fieldset>
  );
}
