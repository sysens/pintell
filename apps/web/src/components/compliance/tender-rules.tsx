'use client';

import type { TenderRulesDraft } from '@pintell/contracts';
import { Badge, Button, cn } from '@pintell/ui';
import { ChevronDownIcon, QuoteIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useId, useState } from 'react';

import { useLanguageNames } from './decision-labels';

type YesNoRule =
  | 'jvAllowed'
  | 'subconsultantExperienceCounted'
  | 'oneEoiPerFirm'
  | 'keyExpertsEvaluatedAtShortlist';
type RuleLabel = 'selectionMethod' | 'submissionLanguages' | 'jvEvaluation' | YesNoRule;

interface RuleRow {
  label: RuleLabel;
  value: string;
}

interface RuleWords {
  yes: string;
  no: string;
  languages: (codes: readonly string[]) => string;
  evaluation: (value: NonNullable<TenderRulesDraft['jvEvaluation']>) => string;
}

/**
 * The rules the tender states, in reading order. A null rule is one the text
 * does not state, which is not a "no", so it gets no row at all.
 */
function ruleRows(rules: TenderRulesDraft, words: RuleWords): RuleRow[] {
  const rows: RuleRow[] = [];
  const yesNo = (label: YesNoRule) => {
    const value = rules[label];
    if (value !== null) {
      rows.push({ label, value: value ? words.yes : words.no });
    }
  };
  if (rules.selectionMethod !== null) {
    rows.push({ label: 'selectionMethod', value: rules.selectionMethod });
  }
  if (rules.submissionLanguages.length > 0) {
    rows.push({
      label: 'submissionLanguages',
      value: words.languages(rules.submissionLanguages),
    });
  }
  yesNo('jvAllowed');
  if (rules.jvEvaluation !== null) {
    rows.push({ label: 'jvEvaluation', value: words.evaluation(rules.jvEvaluation) });
  }
  yesNo('subconsultantExperienceCounted');
  yesNo('oneEoiPerFirm');
  yesNo('keyExpertsEvaluatedAtShortlist');
  return rows;
}

/**
 * How to bid rather than who may (M3 §3): selection method, languages, JV
 * and EOI rules, what the wording leaves open, and the tender's own sentences
 * on request. Nothing is shown when the tender states none of it.
 */
export function TenderRules({ rules }: { rules: TenderRulesDraft }) {
  const t = useTranslations('webCompliance.decision.rules');
  const enums = useTranslations('enums');
  const languages = useLanguageNames();
  const [quotesOpen, setQuotesOpen] = useState(false);
  const headingId = useId();
  const quotesId = useId();
  const rows = ruleRows(rules, {
    yes: t('yes'),
    no: t('no'),
    languages,
    evaluation: (value) => enums(`jvEvaluation.${value}`),
  });
  const { ambiguityFlags: flags, evidenceQuotes: quotes } = rules;
  if (rows.length === 0 && flags.length === 0 && quotes.length === 0) {
    return null;
  }
  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-2">
      <h3 id={headingId} className="text-heading border-b pb-2 text-sm font-semibold">
        {t('title')}
      </h3>
      {rows.length > 0 ? (
        <dl className="flex flex-col divide-y">
          {rows.map((row) => (
            <div
              key={row.label}
              className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 py-1.5"
            >
              <dt className="text-muted-foreground text-sm">{t(row.label)}</dt>
              <dd className="text-heading text-sm font-medium">{row.value}</dd>
            </div>
          ))}
        </dl>
      ) : null}
      {flags.length > 0 ? (
        <div className="flex flex-col gap-1.5">
          <p className="text-warning-foreground text-xs font-semibold">{t('ambiguity')}</p>
          <ul className="flex flex-wrap gap-1.5">
            {flags.map((flag) => (
              <li key={flag}>
                <Badge variant="warning-light" radius="full">
                  {enums(`ambiguityFlag.${flag}`)}
                </Badge>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {quotes.length > 0 ? (
        <div className="flex flex-col gap-2">
          <Button
            variant="link"
            size="sm"
            className="h-auto w-fit p-0 text-xs max-sm:min-h-11"
            aria-expanded={quotesOpen}
            aria-controls={quotesId}
            onClick={() => {
              setQuotesOpen((open) => !open);
            }}
          >
            {quotesOpen ? t('hideQuotes') : t('showQuotes', { count: quotes.length })}
            <ChevronDownIcon
              aria-hidden="true"
              className={cn('size-3.5', quotesOpen && 'rotate-180')}
            />
          </Button>
          <ul id={quotesId} hidden={!quotesOpen} className="flex flex-col gap-2">
            {quotes.map((quote, index) => (
              <li key={index}>
                {/* Verbatim tender text, never translated: the warrant of each rule. */}
                <blockquote className="bg-muted/40 relative rounded-r-md border-l-2 py-2 pr-3 pl-8 text-[0.8125rem] leading-relaxed">
                  <QuoteIcon
                    aria-hidden="true"
                    className="text-muted-foreground absolute top-2.5 left-2.5 size-3.5"
                  />
                  {quote}
                </blockquote>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  );
}
