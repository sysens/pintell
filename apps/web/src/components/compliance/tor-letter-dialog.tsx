'use client';

import { ensureError, LOCALES, type Locale } from '@pintell/contracts';
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  Label,
  Textarea,
} from '@pintell/ui';
import { CopyIcon, DownloadIcon, MailIcon } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useId, useReducer, useRef, useState } from 'react';

import { useApiClient, useApiErrorMessage } from '@/lib/api/browser';
import { letterAsText, torLetterReducer } from '@/lib/compliance/tor-letter';

function download(filename: string, text: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }));
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

/**
 * "Request the ToR": drafts a letter to the notice's contact, streamed into
 * the dialog as it is written. Facts come only from the notice; the vendor
 * reviews and sends it themselves.
 */
export function TorLetterDialog({ tenderId }: { tenderId: string }) {
  const t = useTranslations('webCompliance.torLetter');
  const common = useTranslations('common.action');
  const localeNames = useTranslations('enums.locale');
  const describe = useApiErrorMessage();
  const errors = useTranslations('errors.code');
  const api = useApiClient();
  const uiLocale = useLocale();
  const ids = useId();
  const [open, setOpen] = useState(false);
  const [letterLocale, setLetterLocale] = useState<Locale>(uiLocale);
  const [notes, setNotes] = useState('');
  const [copied, setCopied] = useState(false);
  const [state, dispatch] = useReducer(torLetterReducer, { status: 'idle' });
  const controller = useRef<AbortController | null>(null);

  useEffect(() => () => controller.current?.abort(), []);

  async function generate(): Promise<void> {
    controller.current?.abort();
    const current = new AbortController();
    controller.current = current;
    dispatch({ event: 'start' });
    const trimmed = notes.trim();
    try {
      for await (const event of api.streamTorLetter(
        tenderId,
        { locale: letterLocale, ...(trimmed === '' ? {} : { notes: trimmed }) },
        { signal: current.signal },
      )) {
        dispatch(event);
      }
    } catch (caught) {
      if (!current.signal.aborted) {
        dispatch({ event: 'failure', error: ensureError(caught) });
      }
    }
  }

  const labels = { to: t('to'), subject: t('subject') };
  const text =
    state.status === 'done'
      ? letterAsText(state.letter, labels)
      : state.status === 'idle'
        ? ''
        : state.draft;

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) {
          controller.current?.abort();
        }
      }}
    >
      <DialogTrigger asChild>
        <Button variant="outline" size="sm">
          <MailIcon aria-hidden="true" />
          {t('open')}
        </Button>
      </DialogTrigger>
      <DialogContent
        className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl"
        closeLabel={common('close')}
      >
        <DialogHeader>
          <DialogTitle>{t('title')}</DialogTitle>
          <DialogDescription>{t('disclaimer')}</DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-end gap-3">
            <div className="flex flex-col gap-1">
              <Label htmlFor={`${ids}-locale`}>{t('language')}</Label>
              <select
                id={`${ids}-locale`}
                value={letterLocale}
                onChange={(event) => {
                  const next = LOCALES.find((locale) => locale === event.target.value);
                  if (next !== undefined) {
                    setLetterLocale(next);
                  }
                }}
                className="border-input bg-background focus-visible:ring-ring h-9 rounded-md border px-2 text-sm outline-none focus-visible:ring-2"
              >
                {LOCALES.map((locale) => (
                  <option key={locale} value={locale}>
                    {localeNames(locale)}
                  </option>
                ))}
              </select>
            </div>
            <Button onClick={() => void generate()} disabled={state.status === 'drafting'}>
              {state.status === 'idle' ? t('generate') : t('regenerate')}
            </Button>
          </div>
          <div className="flex flex-col gap-1">
            <Label htmlFor={`${ids}-notes`}>{t('notes')}</Label>
            <Textarea
              id={`${ids}-notes`}
              value={notes}
              maxLength={2000}
              onChange={(event) => {
                setNotes(event.target.value);
              }}
              placeholder={t('notesPlaceholder')}
              rows={2}
            />
          </div>
          <div
            aria-live="polite"
            aria-busy={state.status === 'drafting'}
            className="flex flex-col gap-2"
          >
            {state.status === 'drafting' ? (
              <p className="text-muted-foreground text-xs">{t('drafting')}</p>
            ) : null}
            {state.status === 'failed' ? (
              <p role="alert" className="text-destructive text-sm">
                {state.error instanceof Error ? describe(state.error) : errors(state.error.code)}
              </p>
            ) : null}
            {text === '' ? null : (
              <pre className="bg-subtle max-h-[50dvh] overflow-y-auto rounded-md border p-3 font-sans text-sm whitespace-pre-wrap">
                {text}
              </pre>
            )}
          </div>
        </div>
        {state.status === 'done' ? (
          <DialogFooter className="gap-2">
            <Button
              variant="outline"
              onClick={() => {
                void navigator.clipboard.writeText(text).then(() => {
                  setCopied(true);
                });
              }}
            >
              <CopyIcon aria-hidden="true" />
              {copied ? common('copied') : common('copy')}
            </Button>
            <Button
              onClick={() => {
                download(`tor-request-${tenderId}.txt`, text);
              }}
            >
              <DownloadIcon aria-hidden="true" />
              {t('download')}
            </Button>
          </DialogFooter>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
