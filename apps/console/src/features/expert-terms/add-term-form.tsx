'use client';

import type { GetOrCreateTermInput } from '@pintell/api-client';
import {
  getOrCreateTermBodySchema,
  type GetOrCreateTermResponse,
  type TermKind,
} from '@pintell/contracts';
import { Button, Input, Label } from '@pintell/ui';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { LoaderCircleIcon, PlusIcon } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useId, useState } from 'react';

import { SectionCard } from '@/components/data/section-card';
import { useFeedback } from '@/components/feedback/use-feedback';
import { rememberNames } from '@/features/experts/term-names';
import { queryKeys } from '@/lib/api/query-keys';
import { useApi } from '@/lib/api/use-api';

import { directoryHref, TERM_FILTER } from './term-links';

/**
 * Adds a value to one vocabulary. The API is get-or-create on the folded name, so the
 * answer says whether a value was created or an existing one returned; both are shown.
 * Mount it with the kind as its key, so switching vocabularies starts empty.
 */
export function AddTermForm({ kind }: { kind: TermKind }) {
  const t = useTranslations('consoleExperts.addTerm');
  const tKind = useTranslations('consoleExperts.termKinds');
  const api = useApi();
  const queryClient = useQueryClient();
  const { failed, succeeded } = useFeedback();
  const id = useId();
  const [name, setName] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [result, setResult] = useState<GetOrCreateTermResponse | null>(null);
  const mutation = useMutation({
    mutationFn: (body: GetOrCreateTermInput) => api.console.terms.getOrCreate(body),
    onSuccess: (response) => {
      const { term } = response;
      rememberNames(TERM_FILTER[term.kind], [{ value: term.id, name: term.name }]);
      void queryClient.invalidateQueries({ queryKey: queryKeys.terms.all });
      setResult(response);
      setName('');
      setSubmitted(false);
      const values = { name: term.name, kind: tKind(term.kind) };
      succeeded(response.created ? t('created', values) : t('existed', values));
    },
    onError: failed,
  });
  const parsed = getOrCreateTermBodySchema.safeParse({ kind, name });
  const invalid = submitted && !parsed.success;

  return (
    <SectionCard title={t('title')} description={t('description')}>
      <form
        className="flex flex-col gap-3"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          setSubmitted(true);
          if (parsed.success) {
            mutation.mutate(parsed.data);
          }
        }}
      >
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${id}-name`}>{t('name')}</Label>
          <Input
            id={`${id}-name`}
            value={name}
            maxLength={200}
            autoComplete="off"
            aria-invalid={invalid}
            aria-describedby={invalid ? `${id}-error` : undefined}
            onChange={(event) => {
              setName(event.target.value);
            }}
          />
          {invalid ? (
            <p id={`${id}-error`} className="text-destructive text-xs font-semibold">
              {t('invalid')}
            </p>
          ) : null}
        </div>
        <Button type="submit" size="sm" className="self-start" disabled={mutation.isPending}>
          {mutation.isPending ? (
            <LoaderCircleIcon className="animate-spin" aria-hidden="true" />
          ) : (
            <PlusIcon aria-hidden="true" />
          )}
          {t('submit')}
        </Button>
      </form>
      {result === null ? null : (
        <div
          role="status"
          className="bg-muted mt-4 flex flex-col gap-1 rounded-md border p-3 text-sm"
        >
          <p>
            {t(result.created ? 'created' : 'existed', {
              name: result.term.name,
              kind: tKind(result.term.kind),
            })}
          </p>
          {result.term.usage === 0 ? null : (
            <Link
              href={directoryHref(result.term.kind, result.term.id)}
              className="text-foreground self-start font-semibold underline-offset-4 hover:underline"
            >
              {t('show')}
            </Link>
          )}
        </div>
      )}
    </SectionCard>
  );
}
