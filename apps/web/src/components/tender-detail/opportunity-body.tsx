import type { TenderDetail } from '@pintell/contracts';
import type { Locale } from '@pintell/i18n';
import { useTranslations } from 'next-intl';

import { ClientMessages } from '@/components/member/client-messages';
import type { MemberPanels } from '@/lib/tenders/member-panels';
import {
  blockOutline,
  type DetailViewer,
  type OpportunityBlockId,
} from '@/lib/tenders/opportunity-blocks';
import type { OpportunityView } from '@/lib/tenders/opportunity-view';

import { AwardCard } from './award-card';
import { ComplianceBlocks } from './compliance-blocks';
import { ContactsCard } from './contacts-card';
import { CostEstimateBlock } from './cost-estimate-block';
import { DocumentsBlock } from './documents-block';
import { EvaluationBlock } from './evaluation-block';
import { KeyExpertsBlock } from './key-experts-block';
import { MemberTools } from './member-tools';
import { OriginalNoticeBlock } from './original-notice-block';
import { PreviewGate } from './preview-gate';
import { ProjectCard } from './project-card';
import { RadarBlock } from './radar-block';
import { ScopeBlock } from './scope-block';
import { SectionNav } from './section-nav';
import { SubmissionBlock } from './submission-block';

/** The `webTenders.sections` message naming each block in the page navigation. */
const NAV_LABELS = {
  'key-facts': 'keyFacts',
  submission: 'submission',
  scope: 'scope',
  'compliance-notice': 'complianceNotice',
  'compliance-tor': 'complianceTor',
  evaluation: 'evaluation',
  'key-experts': 'keyExperts',
  'cost-estimate': 'costEstimate',
  award: 'award',
  radar: 'radar',
  documents: 'documents',
  contacts: 'contacts',
  project: 'project',
  workspace: 'workspace',
  'original-notice': 'originalNotice',
} as const satisfies Record<OpportunityBlockId, string>;

export interface OpportunityBodyProps {
  tender: TenderDetail;
  view: OpportunityView;
  panels: MemberPanels | null;
  viewer: DetailViewer;
  /** Signed in, but the organization is not confirmed yet. */
  pending: boolean;
  /** Where sign-in returns the visitor to. */
  returnTo: string;
  locale: Locale;
}

/**
 * The opportunity page below its header: the section navigation and every
 * block in the one order all banks share. Blocks without data are absent,
 * and each block asks the access seam whether this viewer may see it.
 */
export function OpportunityBody({
  tender,
  view,
  panels,
  viewer,
  pending,
  returnTo,
  locale,
}: OpportunityBodyProps) {
  const t = useTranslations('webTenders.sections');
  const full = tender.access === 'full' ? tender : null;
  const has = (block: OpportunityBlockId) => view.present.has(block);
  const outline = blockOutline(view.present, viewer).flatMap((block) => {
    const item = { id: block, label: t(NAV_LABELS[block]) };
    return viewer === 'visitor' && block === 'workspace'
      ? [{ id: 'access', label: t('access') }, item]
      : [item];
  });
  const requirements = panels?.requirements ?? null;
  const award = full?.award ?? null;
  return (
    <>
      <SectionNav
        variant="rail"
        label={t('nav')}
        items={outline}
        className="sticky top-20 hidden xl:block"
      />
      <div className="flex min-w-0 flex-col gap-5">
        <SectionNav
          variant="strip"
          label={t('nav')}
          items={outline}
          className="bg-canvas/95 supports-[backdrop-filter]:bg-canvas/80 sticky top-16 z-10 border-b py-1.5 backdrop-blur xl:hidden print:hidden"
        />
        <ClientMessages locale={locale} namespaces={['webCompliance', 'enums']}>
          {view.submission === null ? null : (
            <SubmissionBlock view={view.submission} tenderTitle={tender.title} viewer={viewer} />
          )}
          {has('scope') ? (
            <ScopeBlock terms={view.terms} excerpt={tender.excerpt} viewer={viewer} />
          ) : null}
          {requirements === null ? null : (
            <ComplianceBlocks
              parts={view.compliance}
              requirements={requirements}
              tenderId={tender.id}
              viewer={viewer}
            />
          )}
          {view.evaluation === null ? null : (
            <EvaluationBlock view={view.evaluation} viewer={viewer} />
          )}
          {view.experts.length === 0 ? null : (
            <KeyExpertsBlock rows={view.experts} viewer={viewer} />
          )}
          {view.cost === null ? null : (
            <CostEstimateBlock
              view={view.cost}
              budgetType={full?.opportunity?.costEstimate?.budgetType ?? null}
              viewer={viewer}
            />
          )}
          {award === null ? null : <AwardCard award={award} viewer={viewer} />}
          {view.radar === null ? null : (
            <RadarBlock view={view.radar} viewer={viewer} tenderId={tender.id} />
          )}
          {full === null || !has('documents') ? null : (
            <DocumentsBlock
              groups={view.documents}
              tor={full.tor}
              tenderTitle={tender.title}
              viewer={viewer}
            />
          )}
          {view.contacts.length === 0 ? null : (
            <ContactsCard groups={view.contacts} title={tender.title} viewer={viewer} />
          )}
          {full === null ? null : (
            <ProjectCard
              project={full.project}
              projectId={tender.projectId}
              detail={panels?.project ?? null}
              contacts={view.contacts}
              currentTenderId={tender.id}
              viewer={viewer}
            />
          )}
        </ClientMessages>
        {viewer === 'visitor' ? (
          <PreviewGate viewer={pending ? 'pending' : 'anonymous'} returnTo={returnTo} />
        ) : null}
        <MemberTools tenderId={tender.id} compliance={full?.compliance ?? null} viewer={viewer} />
        {full === null || !has('original-notice') ? null : (
          <OriginalNoticeBlock html={full.bodyHtml} viewer={viewer} />
        )}
      </div>
    </>
  );
}
