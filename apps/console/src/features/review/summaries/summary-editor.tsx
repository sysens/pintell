'use client';

import type { ConsoleSummaryDetail } from '@pintell/contracts';
import { Input, Label, Textarea } from '@pintell/ui';
import { useTranslations } from 'next-intl';
import { useId } from 'react';

import { SectionCard } from '@/components/data/section-card';

import { EvidenceQuote } from '../shared/evidence-quote';
import { GroundingBadge } from '../shared/requirement-badges';
import { parseWeight, type SummaryDraft } from './summary-draft';

const LANGUAGES = ['en', 'uz', 'ru'] as const;
type Language = (typeof LANGUAGES)[number];

function textPatch(language: Language, value: string): Partial<SummaryDraft> {
  switch (language) {
    case 'en':
      return { en: value };
    case 'uz':
      return { uz: value };
    case 'ru':
      return { ru: value };
  }
}

function SummaryTexts({
  draft,
  onChange,
}: {
  draft: SummaryDraft;
  onChange: (patch: Partial<SummaryDraft>) => void;
}) {
  const t = useTranslations('consoleReview.summaries.editor');
  const baseId = useId();
  return (
    <SectionCard title={t('scopeTitle')} description={t('scopeDescription')}>
      <div className="grid gap-4 lg:grid-cols-3">
        {LANGUAGES.map((language) => (
          <div key={language} className="flex flex-col gap-1.5">
            <Label htmlFor={`${baseId}-${language}`}>{t(`language.${language}`)}</Label>
            <Textarea
              id={`${baseId}-${language}`}
              rows={10}
              maxLength={6000}
              value={draft[language]}
              aria-invalid={draft[language].trim() === ''}
              onChange={(event) => {
                onChange(textPatch(language, event.target.value));
              }}
            />
          </div>
        ))}
      </div>
    </SectionCard>
  );
}

/**
 * The reading an operator reviews: the summary in three languages, and each evaluation
 * criterion and required document with the quote it was read from. Wording and weights
 * can be corrected; quotes are the source's own words and are shown, never edited.
 */
export function SummaryEditor({
  detail,
  draft,
  onChange,
}: {
  detail: ConsoleSummaryDetail;
  draft: SummaryDraft;
  onChange: (patch: Partial<SummaryDraft>) => void;
}) {
  const t = useTranslations('consoleReview.summaries.editor');
  return (
    <div className="flex flex-col gap-4">
      <SummaryTexts draft={draft} onChange={onChange} />
      <SectionCard title={t('criteriaTitle', { count: detail.criteria.length })}>
        {detail.criteria.length === 0 ? (
          <p className="text-muted-foreground text-sm">{t('noCriteria')}</p>
        ) : (
          <ol className="flex flex-col gap-4">
            {detail.criteria.map((row) => {
              const edited = draft.criteria[row.id] ?? { criterion: '', weight: '' };
              return (
                <li key={row.id} className="flex flex-col gap-2 border-b pb-4 last:border-b-0">
                  <div className="flex flex-wrap items-end gap-3">
                    <div className="flex min-w-64 flex-1 flex-col gap-1.5">
                      <Label htmlFor={`criterion-${row.id}`}>{t('criterion')}</Label>
                      <Input
                        id={`criterion-${row.id}`}
                        maxLength={500}
                        value={edited.criterion}
                        onChange={(event) => {
                          onChange({
                            criteria: {
                              ...draft.criteria,
                              [row.id]: { ...edited, criterion: event.target.value },
                            },
                          });
                        }}
                      />
                    </div>
                    <div className="flex w-28 flex-col gap-1.5">
                      <Label htmlFor={`weight-${row.id}`}>{t('weight')}</Label>
                      <Input
                        id={`weight-${row.id}`}
                        inputMode="decimal"
                        value={edited.weight}
                        aria-invalid={parseWeight(edited.weight) === undefined}
                        onChange={(event) => {
                          onChange({
                            criteria: {
                              ...draft.criteria,
                              [row.id]: { ...edited, weight: event.target.value },
                            },
                          });
                        }}
                      />
                    </div>
                    <GroundingBadge grounding={row.grounding} />
                  </div>
                  <EvidenceQuote quote={row.evidenceQuote} />
                </li>
              );
            })}
          </ol>
        )}
      </SectionCard>
      <SectionCard title={t('documentsTitle', { count: detail.documents.length })}>
        {detail.documents.length === 0 ? (
          <p className="text-muted-foreground text-sm">{t('noDocuments')}</p>
        ) : (
          <ol className="flex flex-col gap-4">
            {detail.documents.map((row) => (
              <li key={row.id} className="flex flex-col gap-2 border-b pb-4 last:border-b-0">
                <div className="flex flex-wrap items-end gap-3">
                  <div className="flex min-w-64 flex-1 flex-col gap-1.5">
                    <Label htmlFor={`document-${row.id}`}>{t('document')}</Label>
                    <Input
                      id={`document-${row.id}`}
                      maxLength={300}
                      value={draft.documents[row.id] ?? ''}
                      onChange={(event) => {
                        onChange({
                          documents: { ...draft.documents, [row.id]: event.target.value },
                        });
                      }}
                    />
                  </div>
                  <GroundingBadge grounding={row.grounding} />
                </div>
                <EvidenceQuote quote={row.evidenceQuote} />
              </li>
            ))}
          </ol>
        )}
      </SectionCard>
    </div>
  );
}
