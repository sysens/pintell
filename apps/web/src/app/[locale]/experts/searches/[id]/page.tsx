import { isApiRequestError } from '@pintell/api-client';
import {
  EVIDENCE_REQUIREMENTS,
  ensureError,
  type ExpertSearchDetail,
  idSchema,
  MATCH_FACTORS,
  MATCH_OUTCOMES,
} from '@pintell/contracts';
import { Badge, EmptyState, PageHeader } from '@pintell/ui';
import { ArrowLeftIcon, LoaderCircleIcon, TriangleAlertIcon } from 'lucide-react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';

import { SEARCH_STATE_VARIANT } from '@/components/experts/search/search-list';
import { SearchExport } from '@/components/experts/search/search-export';
import { SearchPosition } from '@/components/experts/search/search-position';
import { SearchRefresh } from '@/components/experts/search/search-refresh';
import { Container } from '@/components/layout/container';
import { ClientMessages } from '@/components/member/client-messages';
import { Link } from '@/i18n/navigation';
import { resolveLocale } from '@/i18n/params';
import { requireMember } from '@/lib/auth/require-member';
import {
  CANDIDATE_COLUMNS,
  type ExportLabels,
  exportFilename,
  POSITION_COLUMNS,
  searchSheets,
} from '@/lib/experts/search-export';
import { routes } from '@/lib/routes';
import { pageMetadata } from '@/lib/seo/metadata';

type Props = PageProps<'/[locale]/experts/searches/[id]'>;

/** The failures a member can act on; every other code reads as "something went wrong". */
const EXPLAINED_FAILURES = [
  'unsupported_document',
  'document_rejected',
  'document_too_large',
  'upload_incomplete',
  'quota_exhausted',
  'service_unavailable',
] as const;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const locale = await resolveLocale(params);
  const { id } = await params;
  const t = await getTranslations({ locale, namespace: 'webExperts.search' });
  return pageMetadata({
    locale,
    path: routes.expertSearch(id),
    title: t('title'),
    description: t('lead'),
    noIndex: true,
  });
}

/**
 * One expert search: while the document is being read, where the reading
 * stands (the page asks again by itself); once read, the positions the
 * document asks for, each with the directory experts who fit it best.
 */
export default async function ExpertSearchPage({ params }: Props) {
  const locale = await resolveLocale(params);
  const { id } = await params;
  const { api } = await requireMember(routes.expertSearch(id), locale);
  if (!idSchema.safeParse(id).success) {
    notFound();
  }
  let search: ExpertSearchDetail;
  try {
    search = await api.organization.expertSearches.get(id);
  } catch (caught) {
    const failure = ensureError(caught);
    if (isApiRequestError(failure) && failure.code === 'not_found') {
      notFound();
    }
    throw failure;
  }
  const t = await getTranslations({ locale, namespace: 'webExperts.search' });
  const pending =
    search.state === 'uploading' || search.state === 'processing' || search.state === 'reading';
  const exportable = search.state === 'ready' && search.positions.length > 0;
  const labels: ExportLabels = {
    positionsSheet: t('export.positionsSheet'),
    candidatesSheet: t('export.candidatesSheet'),
    column: Object.fromEntries(
      [...POSITION_COLUMNS, ...CANDIDATE_COLUMNS].map((key) => [key, t(`export.column.${key}`)]),
    ) as ExportLabels['column'],
    factor: Object.fromEntries(
      MATCH_FACTORS.map((factor) => [factor, t(`match.factor.${factor}`)]),
    ) as ExportLabels['factor'],
    requirement: Object.fromEntries(
      EVIDENCE_REQUIREMENTS.map((requirement) => [
        requirement,
        t('export.requirement', { requirement: t(`evidence.requirement.${requirement}`) }),
      ]),
    ) as ExportLabels['requirement'],
    outcome: Object.fromEntries(
      MATCH_OUTCOMES.map((outcome) => [outcome, t(`evidence.outcome.${outcome}`)]),
    ) as ExportLabels['outcome'],
    yes: t('export.yes'),
    no: t('export.no'),
  };
  const failure =
    EXPLAINED_FAILURES.find((code) => code === search.failureCode) ?? ('other' as const);
  return (
    <ClientMessages locale={locale} namespaces={['webExperts']}>
      <div className="bg-canvas flex-1">
        <Container className="flex flex-col gap-5 py-6 sm:py-8">
          <Link
            href={routes.expertSearches}
            className="text-muted-foreground hover:text-foreground flex w-fit items-center gap-1 text-sm"
          >
            <ArrowLeftIcon aria-hidden="true" className="size-4" />
            {t('result.back')}
          </Link>
          <PageHeader
            title={search.title}
            // A file name is often one long word ("RFP-Supervision-C24_ver_02.02.2026"): let it wrap.
            titleClassName="[overflow-wrap:anywhere]"
            description={
              search.state === 'ready'
                ? t('result.summary', { count: search.positionsFound })
                : undefined
            }
            actions={
              <div className="flex flex-wrap items-start gap-3">
                {exportable ? (
                  <SearchExport
                    filename={exportFilename(search.title)}
                    sheets={searchSheets(search, labels, locale)}
                  />
                ) : null}
                <Badge variant={SEARCH_STATE_VARIANT[search.state]} size="lg">
                  {t(`state.${search.state}`)}
                </Badge>
              </div>
            }
            className="pb-0"
          />
          {pending ? (
            <section
              role="status"
              aria-live="polite"
              className="bg-card flex items-start gap-3 rounded-lg border p-4 sm:p-5"
            >
              <SearchRefresh />
              <LoaderCircleIcon
                aria-hidden="true"
                className="text-primary mt-0.5 size-5 shrink-0 animate-spin motion-reduce:animate-none"
              />
              <div className="flex flex-col gap-1">
                <h2 className="text-heading text-sm font-semibold">{t('progress.title')}</h2>
                <p className="text-foreground text-sm">
                  {t(
                    `progress.${search.state === 'uploading' ? 'uploading' : search.state === 'processing' ? 'processing' : 'reading'}`,
                  )}
                </p>
                <p className="text-muted-foreground text-xs">{t('progress.refresh')}</p>
              </div>
            </section>
          ) : null}
          {search.state === 'failed' ? (
            <section
              role="alert"
              className="border-destructive/30 bg-destructive/5 flex items-start gap-3 rounded-lg border p-4 sm:p-5"
            >
              <TriangleAlertIcon
                aria-hidden="true"
                className="text-destructive mt-0.5 size-5 shrink-0"
              />
              <div className="flex flex-col gap-1.5">
                <h2 className="text-heading text-sm font-semibold">{t('failure.title')}</h2>
                <p className="text-foreground text-sm">{t(`failure.${failure}`)}</p>
                <Link
                  href={routes.expertSearches}
                  className="text-foreground w-fit text-sm font-semibold underline-offset-2 hover:underline"
                >
                  {t('failure.again')}
                </Link>
              </div>
            </section>
          ) : null}
          {search.state === 'ready' && search.textSource === 'transcribed' ? (
            <p
              role="note"
              className="border-border bg-muted/40 text-foreground max-w-prose rounded-lg border p-3 text-sm"
            >
              {t('result.transcribed')}
              {search.textIncomplete ? ` ${t('result.transcribedIncomplete')}` : null}
            </p>
          ) : null}
          {search.state === 'ready' ? (
            search.positions.length === 0 ? (
              <EmptyState title={t('result.none')} description={t('result.noneBody')} />
            ) : (
              <>
                <p className="text-muted-foreground max-w-prose text-xs">
                  {t('result.disclaimer')}
                  {search.groupWeights === null
                    ? null
                    : ` ${t('result.weights', search.groupWeights)}`}
                </p>
                <ul className="flex flex-col gap-4">
                  {search.positions.map((position) => (
                    <li key={position.id}>
                      <SearchPosition searchId={search.id} position={position} />
                    </li>
                  ))}
                </ul>
              </>
            )
          ) : null}
          {search.state === 'ready' && search.withheld > 0 ? (
            <p className="text-muted-foreground text-xs">
              {t('result.withheld', { count: search.withheld })}
            </p>
          ) : null}
        </Container>
      </div>
    </ClientMessages>
  );
}
