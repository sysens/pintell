'use client';

import { Button, Input, Label } from '@pintell/ui';
import { FilterIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useId, useState } from 'react';

import {
  AUDIT_FILTER_KEYS,
  AUDIT_PARAMS,
  isBackwardRange,
  type AuditFilterKey,
  type AuditFilters,
} from './audit-filters';

type Draft = Readonly<Record<AuditFilterKey, string>>;

type TextKey = Exclude<AuditFilterKey, 'from' | 'to'>;

const TEXT_FIELDS: readonly TextKey[] = [
  'actorId',
  'action',
  'resourceType',
  'resourceId',
  'organizationId',
];

const ERROR_KEY = {
  actorId: 'invalidId',
  action: 'invalidAction',
  resourceType: 'invalidResourceType',
  resourceId: 'invalidResourceId',
  organizationId: 'invalidId',
} as const satisfies Record<TextKey, string>;

function draftOf(filters: AuditFilters): Draft {
  return {
    actorId: filters.actorId ?? '',
    action: filters.action ?? '',
    resourceType: filters.resourceType ?? '',
    resourceId: filters.resourceId ?? '',
    organizationId: filters.organizationId ?? '',
    from: filters.from ?? '',
    to: filters.to ?? '',
  };
}

function orUndefined(text: string): string | undefined {
  return text === '' ? undefined : text;
}

/** The draft as filters, or the fields whose text the contract's schemas refuse. */
export function parseDraft(
  draft: Draft,
): { ok: true; filters: AuditFilters } | { ok: false; invalid: ReadonlySet<AuditFilterKey> } {
  const filters: AuditFilters = {};
  const invalid = new Set<AuditFilterKey>();
  for (const key of AUDIT_FILTER_KEYS) {
    const raw = draft[key].trim();
    if (raw === '') {
      continue;
    }
    const value = AUDIT_PARAMS[key].parse(raw);
    if (value === undefined) {
      invalid.add(key);
    } else {
      filters[key] = value;
    }
  }
  return invalid.size === 0 ? { ok: true, filters } : { ok: false, invalid };
}

/**
 * The audit filters as one form: typing edits a draft, Apply (or Enter) validates it and
 * writes it to the URL. Values applied elsewhere (a click in a row, Back) replace the draft.
 */
export function AuditFilterForm({
  filters,
  onApply,
}: {
  filters: AuditFilters;
  onApply: (filters: AuditFilters) => void;
}) {
  const t = useTranslations('consoleAudit.filters');
  const baseId = useId();
  const rangeHintId = useId();
  const [draft, setDraft] = useState<Draft>(() => draftOf(filters));
  const [applied, setApplied] = useState(filters);
  const [invalid, setInvalid] = useState<ReadonlySet<AuditFilterKey>>(() => new Set());
  if (filters !== applied) {
    setApplied(filters);
    setDraft(draftOf(filters));
    setInvalid(new Set());
  }
  const backward = isBackwardRange(orUndefined(draft.from), orUndefined(draft.to));
  const update = (key: AuditFilterKey, value: string) => {
    setDraft((current) => ({ ...current, [key]: value }));
    if (invalid.has(key)) {
      setInvalid((current) => new Set([...current].filter((item) => item !== key)));
    }
  };

  const errorId = (key: AuditFilterKey) => `${baseId}-${key}-error`;

  return (
    <form
      className="flex flex-1 flex-wrap items-end gap-3"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        const parsed = parseDraft(draft);
        if (!parsed.ok) {
          setInvalid(parsed.invalid);
          return;
        }
        if (!backward) {
          onApply(parsed.filters);
        }
      }}
    >
      {TEXT_FIELDS.map((key) => {
        const id = `${baseId}-${key}`;
        const bad = invalid.has(key);
        return (
          <div key={key} className="flex flex-col gap-1.5">
            <Label htmlFor={id} className="text-xs">
              {t(key)}
            </Label>
            <Input
              id={id}
              value={draft[key]}
              autoComplete="off"
              spellCheck={false}
              aria-invalid={bad}
              aria-describedby={bad ? errorId(key) : undefined}
              className="h-8 w-44 font-mono text-xs"
              onChange={(event) => {
                update(key, event.target.value);
              }}
            />
          </div>
        );
      })}
      {(['from', 'to'] as const).map((key) => {
        const id = `${baseId}-${key}`;
        return (
          <div key={key} className="flex flex-col gap-1.5">
            <Label htmlFor={id} className="text-xs">
              {t(key)}
            </Label>
            <Input
              id={id}
              type="date"
              value={draft[key]}
              aria-invalid={key === 'to' && backward}
              aria-describedby={rangeHintId}
              className="h-8 w-40 tabular-nums"
              onChange={(event) => {
                update(key, event.target.value);
              }}
            />
          </div>
        );
      })}
      <Button type="submit" size="sm" variant="outline" disabled={backward}>
        <FilterIcon aria-hidden="true" />
        {t('apply')}
      </Button>
      <div className="flex basis-full flex-col gap-0.5 text-xs">
        {TEXT_FIELDS.filter((key) => invalid.has(key)).map((key) => (
          <p key={key} id={errorId(key)} className="text-destructive">
            {t('fieldError', { field: t(key), error: t(ERROR_KEY[key]) })}
          </p>
        ))}
        <p
          id={rangeHintId}
          aria-live="polite"
          className={backward ? 'text-destructive' : 'text-muted-foreground'}
        >
          {backward ? t('invalidRange') : t('rangeHint')}
        </p>
      </div>
    </form>
  );
}
