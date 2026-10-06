'use client';

import { isCanonicalKey, type ProfileRecord } from '@pintell/contracts';
import { DataTable, KeyValueList } from '@pintell/ui';
import type { ColumnDef } from '@tanstack/react-table';
import { useMessages, useTranslations } from 'next-intl';
import { useMemo } from 'react';

import type { Formatters } from '@/lib/format/use-format';

import {
  type CollectionEntry,
  type ScalarEntry,
  type ShownValue,
  showValue,
} from './vendor-profile';

const ENTITIES = [
  'contracts',
  'turnover',
  'registrations',
  'staff',
  'experts',
  'certificates',
  'equipment',
  'conflict_sources',
  'languages',
  'assignments',
  'education',
] as const;
type Entity = (typeof ENTITIES)[number];

/** A company's or an expert's collection, which the messages name. */
function isEntity(entity: string): entity is Entity {
  return ENTITIES.some((known) => known === entity);
}

/**
 * One declared value in the operator's language; money keeps its own
 * currency, a code reads as its label (or as itself when the vocabulary has
 * no such code), evidence as the number of documents behind the fact.
 */
function ValueText({ value, format }: { value: ShownValue; format: Formatters }) {
  const t = useTranslations('consoleOrganizations.vendorProfile');
  const messages = useMessages();
  switch (value.type) {
    case 'text':
      return <span className="whitespace-pre-line">{value.text}</span>;
    case 'number':
      return format.number(value.value);
    case 'year':
      return String(value.value);
    case 'date':
      return format.calendarDate(value.value);
    case 'money':
      return t('money', { amount: format.number(value.amount), currency: value.currency });
    case 'flag':
      return value.value ? t('yes') : t('no');
    case 'codes': {
      const labels: Readonly<Record<string, string>> = messages.enums.vocab[value.vocabulary];
      return value.codes.map((code) => labels[code] ?? code).join(', ');
    }
    case 'documents':
      return t('documents', { count: value.count });
  }
}

/** Single declared values, the editor's first; an undeclared one says so rather than hiding. */
export function ScalarList({
  entries,
  format,
}: {
  entries: readonly ScalarEntry[];
  format: Formatters;
}) {
  const t = useTranslations('consoleOrganizations.vendorProfile');
  const tKeys = useTranslations('enums.requirementKey');
  const messages = useMessages();
  const named: Readonly<Record<string, string>> =
    messages.consoleOrganizations.vendorProfile.scalarField;
  return (
    <KeyValueList
      items={entries.map((entry) => ({
        id: entry.key,
        label: named[entry.key] ?? (isCanonicalKey(entry.key) ? tKeys(entry.key) : entry.key),
        value:
          entry.value === null ? (
            <span className="text-muted-foreground">{t('undeclared')}</span>
          ) : (
            <span>
              <ValueText value={entry.value} format={format} />
              {entry.evidence === 0 ? null : (
                <span className="text-muted-foreground">
                  {' · '}
                  {t('documents', { count: entry.evidence })}
                </span>
              )}
            </span>
          ),
      }))}
    />
  );
}

function useRecordColumns(entry: CollectionEntry, format: Formatters): ColumnDef<ProfileRecord>[] {
  const messages = useMessages();
  const tValue = useTranslations('consoleLayout.value');
  return useMemo((): ColumnDef<ProfileRecord>[] => {
    const labels: Readonly<Record<string, string>> = isEntity(entry.entity)
      ? messages.consoleOrganizations.vendorProfile.recordField[entry.entity]
      : {};
    return entry.fields.map((field): ColumnDef<ProfileRecord> => ({
      id: field.key,
      header: labels[field.key] ?? field.key,
      cell: ({ row }) => {
        const value = showValue(row.original[field.key], field.kind, field.vocabulary);
        return value === null ? (
          <span className="text-muted-foreground">{tValue('empty')}</span>
        ) : (
          <ValueText value={value} format={format} />
        );
      },
    }));
  }, [entry, messages, tValue, format]);
}

/** One record collection with its explicit state: not declared, declared none, or records. */
export function CollectionSection({
  entry,
  format,
}: {
  entry: CollectionEntry;
  format: Formatters;
}) {
  const t = useTranslations('consoleOrganizations.vendorProfile');
  const columns = useRecordColumns(entry, format);
  const title = isEntity(entry.entity) ? t(`collection.${entry.entity}`) : entry.entity;
  const state =
    entry.state === 'undeclared'
      ? t('undeclared')
      : entry.state === 'none'
        ? t('declaredNone')
        : t('records', { count: entry.records.length });
  return (
    <section className="flex flex-col gap-2" aria-label={title}>
      <h3 className="flex flex-wrap items-baseline gap-x-2 text-sm font-semibold">
        {title}
        <span className="text-muted-foreground text-xs font-normal">{state}</span>
      </h3>
      {entry.state === 'rows' ? (
        <DataTable caption={title} columns={columns} data={entry.records} />
      ) : null}
    </section>
  );
}
