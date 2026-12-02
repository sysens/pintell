'use client';

import { Button, EmptyState, ErrorState, Skeleton } from '@pintell/ui';
import { BookOpenTextIcon, ListChecksIcon, UserRoundCheckIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useCallback, useState } from 'react';

import { CitationDock } from '@/components/citations/citation-dock';
import { SplitLayout } from '@/components/split/split-layout';
import { useApiErrorMessage } from '@/lib/api/browser';
import type { DockedCitation } from '@/lib/citations/dock-store';
import { useAnalysis, useAssessment } from '@/lib/compliance/queries';
import { useDeclarations } from '@/lib/compliance/use-declarations';
import { routes } from '@/lib/routes';

import { AnalysisCard } from './analysis-card';
import { ComplianceFooter } from './compliance-footer';
import { DecisionCard } from './decision-card';
import { DocumentSlots } from './document-slots';
import { ExpertPositionsPanel } from './expert-positions-panel';
import { JvSimulationPanel } from './jv-simulation-panel';
import { MatchScoreCard } from './match-score-card';
import { PartnersPanel } from './partners-panel';
import { ReadinessMeter } from './readiness-meter';
import { RequirementGroups } from './requirement-groups';
import { SimilarAwardsPanel } from './similar-awards-panel';
import { SimilarityCheck, similarityUndecided } from './similarity-check';
import { SourcePane } from './source-pane';
import { SourceStrip } from './source-strip';
import { StatusBanner } from './status-banner';
import { SummaryCard } from './summary-card';
import { TorLetterDialog } from './tor-letter-dialog';

/**
 * The compliance check (legacy L-58): what it was read from and as whom, the
 * verdict and readiness on top, the requirements with their evidence, working
 * and the vendor's answers, the tender's own text docked beside them, and the
 * panels that help act on it. The docked pane shows the tender's source or a
 * similar award's matched passage; it is local state, so leaving the page
 * closes it. The tender's title and reference head a JV clarification request.
 */
export function ComplianceWorkspace({
  tenderId,
  title,
  reference,
}: {
  tenderId: string;
  title: string;
  reference: string | null;
}) {
  const t = useTranslations('webCompliance');
  const common = useTranslations('common.action');
  const describe = useApiErrorMessage();
  const [activeId, setActiveId] = useState<string | null>(null);
  const [paneOpen, setPaneOpen] = useState(false);
  const [paneWidth, setPaneWidth] = useState<number | null>(null);
  const [documentId, setDocumentId] = useState<string | null>(null);
  const [passage, setPassage] = useState<DockedCitation | null>(null);
  const assessment = useAssessment(tenderId);
  // Until the tender is analysed, an empty list means "not read yet", which the card says.
  const analysed = useAnalysis(tenderId).data?.state === 'done';
  const declarations = useDeclarations(tenderId, assessment.data);

  const onShow = useCallback((requirementId: string) => {
    setActiveId((current) => (current === requirementId ? null : requirementId));
    setPassage(null);
    setPaneOpen(true);
  }, []);
  const openPassage = useCallback((docked: DockedCitation) => {
    setPassage(docked);
    setPaneOpen(true);
  }, []);
  const closePane = useCallback(() => {
    setPaneOpen(false);
    setActiveId(null);
    setPassage(null);
  }, []);
  const sourceShown = paneOpen && passage === null;

  const data = assessment.data;
  const undecided = data === undefined ? 0 : similarityUndecided(data.groups);
  const main = (
    <div className="max-w-page mx-auto flex w-full flex-col gap-5 px-4 py-5 sm:px-6 sm:py-6">
      <div className="bg-card flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-xl border px-3 py-2 shadow-xs">
        {/* A div, not a p: while loading it holds the Skeleton, itself a div. */}
        <div className="text-muted-foreground flex min-w-0 items-center gap-2 text-xs">
          <UserRoundCheckIcon aria-hidden="true" className="size-4 shrink-0" />
          {data === undefined ? (
            <Skeleton className="h-3.5 w-40" />
          ) : (
            <span className="truncate">{t('footer.assessedAs', { name: data.profileName })}</span>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <TorLetterDialog tenderId={tenderId} />
          <Button
            variant={sourceShown ? 'secondary' : 'outline'}
            size="sm"
            className="max-sm:h-11"
            onClick={() => {
              setPassage(null);
              setPaneOpen(!sourceShown);
            }}
            aria-expanded={sourceShown}
            aria-controls="source-pane"
          >
            <BookOpenTextIcon aria-hidden="true" />
            {sourceShown ? t('source.hide') : t('source.open')}
          </Button>
        </div>
      </div>
      <SourceStrip tenderId={tenderId} />
      <AnalysisCard tenderId={tenderId} />
      <div className="grid grid-cols-1 items-start gap-5 @4xl:grid-cols-[minmax(0,1fr)_21rem]">
        <div className="flex min-w-0 flex-col gap-5">
          {data === undefined ? (
            assessment.error === null ? (
              <div className="flex flex-col gap-4" aria-busy="true">
                <Skeleton className="h-20 w-full rounded-lg" />
                <Skeleton className="h-44 w-full rounded-xl" />
                <Skeleton className="h-40 w-full rounded-lg" />
                <Skeleton className="h-40 w-full rounded-lg" />
              </div>
            ) : (
              <ErrorState
                title={t('layout.verdictSection')}
                description={describe(assessment.error)}
                retryLabel={common('retry')}
                onRetry={() => void assessment.refetch()}
              />
            )
          ) : (
            <>
              <StatusBanner assessment={data} />
              {data.decision === null ? null : (
                <>
                  <DecisionCard
                    decision={data.decision}
                    groups={data.groups}
                    radarHref={`${routes.tender(tenderId, title)}#radar`}
                  >
                    {undecided === 0 ? null : (
                      <SimilarityCheck
                        tenderId={tenderId}
                        count={undecided}
                        onRefresh={() => void assessment.refetch()}
                      />
                    )}
                  </DecisionCard>
                  <JvSimulationPanel
                    tenderId={tenderId}
                    groups={data.groups}
                    title={title}
                    reference={reference}
                  />
                </>
              )}
              <ReadinessMeter score={data.score} status={data.status} saving={declarations.busy} />
              {data.groups.length === 0 ? (
                analysed ? (
                  <EmptyState
                    icon={<ListChecksIcon />}
                    title={t('empty.title')}
                    description={t('empty.body')}
                  />
                ) : null
              ) : (
                <RequirementGroups
                  assessment={data}
                  declarations={declarations}
                  activeRequirementId={activeId}
                  onShow={onShow}
                  refreshing={assessment.isPlaceholderData}
                />
              )}
              <ComplianceFooter assessment={data} />
            </>
          )}
        </div>
        <div className="flex min-w-0 flex-col gap-5">
          <MatchScoreCard tenderId={tenderId} />
          <DocumentSlots tenderId={tenderId} />
          <SummaryCard tenderId={tenderId} />
        </div>
      </div>
      <section aria-labelledby="compliance-support" className="flex flex-col gap-3 border-t pt-6">
        <div className="flex flex-col gap-1">
          <h2 id="compliance-support" className="text-heading font-display text-lg font-semibold">
            {t('layout.support')}
          </h2>
          <p className="text-muted-foreground text-sm">{t('layout.supportLead')}</p>
        </div>
        <div className="grid items-start gap-5 @4xl:grid-cols-2">
          <ExpertPositionsPanel tenderId={tenderId} />
          <div className="flex flex-col gap-5">
            <SimilarAwardsPanel tenderId={tenderId} onOpenPassage={openPassage} />
            <PartnersPanel tenderId={tenderId} />
          </div>
        </div>
      </section>
    </div>
  );

  return (
    <SplitLayout
      main={main}
      pane={
        !paneOpen ? null : passage === null ? (
          <SourcePane
            tenderId={tenderId}
            activeRequirementId={activeId}
            documentId={documentId}
            onDocumentChange={setDocumentId}
          />
        ) : (
          <CitationDock cited={passage} />
        )
      }
      paneId="source-pane"
      paneTitle={passage === null ? t('source.title') : passage.title}
      width={paneWidth}
      onWidthChange={setPaneWidth}
      onClose={closePane}
      labels={{ close: t('source.close'), resize: t('source.resize') }}
    />
  );
}
