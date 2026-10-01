'use client';

import type { JsonObject, JsonValue } from '@pintell/contracts';
import {
  Button,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@pintell/ui';
import { FileJsonIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';

import { CopyButton } from './copy-button';
import { beforeAfter } from './json-changes';

/**
 * JSON as text. React escapes every character, so recorded values (which may hold markup
 * typed by anyone) are shown, never interpreted.
 */
function JsonBlock({ value }: { value: JsonValue }) {
  return (
    <pre className="bg-muted max-h-96 overflow-auto rounded-md p-3 font-mono text-xs leading-relaxed break-words whitespace-pre-wrap">
      {JSON.stringify(value, null, 2)}
    </pre>
  );
}

/** One recorded value: scalars inline, objects and arrays pretty-printed. */
function JsonCell({ value }: { value: JsonValue | undefined }) {
  const tValue = useTranslations('consoleLayout.value');
  if (value === undefined) {
    return <span className="text-muted-foreground">{tValue('empty')}</span>;
  }
  if (value === null || value === '') {
    return <code className="text-muted-foreground font-mono text-xs">{JSON.stringify(value)}</code>;
  }
  if (typeof value === 'string') {
    return <span className="break-words whitespace-pre-wrap">{value}</span>;
  }
  if (typeof value === 'number' || typeof value === 'boolean') {
    return <code className="font-mono text-xs">{String(value)}</code>;
  }
  return <JsonBlock value={value} />;
}

/** The `changes` of an audit entry: a before/after table when it has those keys, else JSON. */
export function ChangesView({ changes }: { changes: JsonObject }) {
  const t = useTranslations('consoleAudit.changes');
  const split = beforeAfter(changes);
  if (split === null) {
    return <JsonBlock value={changes} />;
  }
  return (
    <div className="flex flex-col gap-4">
      <Table>
        <TableCaption className="sr-only">{t('title')}</TableCaption>
        <TableHeader>
          <TableRow>
            <TableHead>{t('field')}</TableHead>
            <TableHead>{t('before')}</TableHead>
            <TableHead>{t('after')}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {split.rows.map((row) => (
            <TableRow
              key={row.field ?? ''}
              data-changed={row.changed}
              className={row.changed ? undefined : 'text-muted-foreground'}
            >
              <TableCell className="align-top font-mono text-xs font-semibold">
                {row.field ?? t('value')}
              </TableCell>
              <TableCell className="max-w-64 align-top whitespace-normal">
                <JsonCell value={row.before} />
              </TableCell>
              <TableCell className="max-w-64 align-top whitespace-normal">
                <JsonCell value={row.after} />
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      {split.rest === null ? null : (
        <section className="flex flex-col gap-2">
          <h3 className="text-sm font-semibold">{t('details')}</h3>
          <JsonBlock value={split.rest} />
        </section>
      )}
    </div>
  );
}

/** "View" in a log row, opening the recorded changes in a side panel. */
export function ChangesSheet({
  changes,
  action,
  time,
}: {
  changes: JsonObject;
  action: string;
  time: string;
}) {
  const t = useTranslations('consoleAudit.changes');
  const tAction = useTranslations('common.action');
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button
        variant="ghost"
        size="sm"
        aria-label={t('openLabel', { action })}
        onClick={() => {
          setOpen(true);
        }}
      >
        <FileJsonIcon aria-hidden="true" />
        {t('open')}
      </Button>
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="right" className="w-full sm:max-w-2xl" closeLabel={tAction('close')}>
          <SheetHeader>
            <SheetTitle>{t('title')}</SheetTitle>
            <SheetDescription>{t('description', { action, time })}</SheetDescription>
          </SheetHeader>
          <div className="px-4">
            <ChangesView changes={changes} />
          </div>
          <SheetFooter>
            <CopyButton
              text={JSON.stringify(changes, null, 2)}
              label={t('copy')}
              showLabel
              variant="outline"
            />
          </SheetFooter>
        </SheetContent>
      </Sheet>
    </>
  );
}
