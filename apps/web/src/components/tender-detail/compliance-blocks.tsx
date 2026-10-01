import type { RequirementRow, TenderRequirements } from '@pintell/contracts';
import { Alert, AlertDescription, Badge, Button } from '@pintell/ui';
import {
  ArrowRightIcon,
  ChevronRightIcon,
  FileTextIcon,
  InfoIcon,
  ScrollTextIcon,
  TriangleAlertIcon,
} from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';

import { EvidenceQuote } from '@/components/compliance/evidence-quote';
import { Link } from '@/i18n/navigation';
import { inLocale } from '@/lib/compliance/localized';
import type { DetailViewer } from '@/lib/tenders/opportunity-blocks';
import type { RequirementGroupView } from '@/lib/tenders/opportunity-rows';
import type { ComplianceParts } from '@/lib/tenders/opportunity-view';
import { routes } from '@/lib/routes';

import { OpportunityBlock } from './opportunity-block';

function RequirementItem({ requirement }: { requirement: RequirementRow }) {
  const t = useTranslations('webTenders.compliance');
  const check = useTranslations('webCompliance.requirement');
  const locale = useLocale();
  return (
    <li className="flex flex-col gap-1.5 rounded-lg border p-3.5">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <p className="text-heading text-sm font-semibold">{inLocale(requirement.labels, locale)}</p>
        {requirement.isMandatory ? (
          <Badge variant="outline" radius="full">
            {check('mandatory')}
          </Badge>
        ) : null}
        {requirement.reviewStatus === 'pending' ? (
          <Badge variant="warning-light" radius="full">
            {t('awaitingReview')}
          </Badge>
        ) : null}
        {requirement.isPrivate ? (
          <Badge variant="secondary" radius="full">
            {check('private')}
          </Badge>
        ) : null}
      </div>
      <p className="text-sm leading-relaxed">{requirement.description}</p>
      <details className="group">
        <summary className="text-muted-foreground hover:text-foreground focus-visible:ring-ring inline-flex min-h-11 cursor-pointer list-none items-center gap-1 rounded-sm text-xs font-semibold outline-none focus-visible:ring-2 sm:min-h-0 [&::-webkit-details-marker]:hidden">
          <ChevronRightIcon
            aria-hidden="true"
            className="size-3.5 transition-transform duration-150 group-open:rotate-90"
          />
          {t('quote')}
        </summary>
        <EvidenceQuote
          quote={requirement.evidenceQuote}
          fromDocument={requirement.sourceDocumentId !== null}
          className="pt-2"
        />
      </details>
    </li>
  );
}

function RequirementList({ groups, prefix }: { groups: RequirementGroupView[]; prefix: string }) {
  const labels = useTranslations('enums.requirementGroup');
  return (
    <div className="flex flex-col gap-5">
      {groups.map((group) => (
        <section
          key={group.group}
          aria-labelledby={`${prefix}-${group.group}`}
          className="flex flex-col gap-2.5"
        >
          <h3 id={`${prefix}-${group.group}`} className="text-heading text-sm font-semibold">
            {labels(group.group)}{' '}
            <span className="text-muted-foreground font-normal tabular-nums">
              ({group.requirements.length})
            </span>
          </h3>
          <ul className="flex flex-col gap-2">
            {group.requirements.map((requirement) => (
              <RequirementItem key={requirement.id} requirement={requirement} />
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

function CheckLink({ tenderId }: { tenderId: string }) {
  const t = useTranslations('webTenders.compliance');
  return (
    <Button asChild variant="outline" size="sm" className="w-fit max-sm:h-11">
      <Link href={routes.tenderTool(tenderId, 'compliance')}>
        {t('check')}
        <ArrowRightIcon aria-hidden="true" />
      </Link>
    </Button>
  );
}

/**
 * Compliance in two separate blocks, never merged: what the expression of
 * interest or notice asks for, and what the Terms of Reference ask for (with
 * the RFP sections when they are read as part of it). Without a ToR held the
 * second block says so in words: the list above is then all that is known.
 */
export function ComplianceBlocks({
  parts,
  requirements,
  tenderId,
  viewer,
}: {
  parts: ComplianceParts;
  requirements: TenderRequirements;
  tenderId: string;
  viewer: DetailViewer;
}) {
  const t = useTranslations('webTenders.compliance');
  const sections = useTranslations('webTenders.sections');
  const check = useTranslations('webCompliance.sections');
  return (
    <>
      {parts.notice.length === 0 ? null : (
        <OpportunityBlock
          id="compliance-notice"
          viewer={viewer}
          title={sections('complianceNotice')}
          icon={<FileTextIcon aria-hidden="true" />}
          description={t('noticeLead')}
          footer={parts.torBlock ? undefined : <CheckLink tenderId={tenderId} />}
        >
          <RequirementList groups={parts.notice} prefix="notice" />
        </OpportunityBlock>
      )}
      {parts.torBlock ? (
        <OpportunityBlock
          id="compliance-tor"
          viewer={viewer}
          title={sections('complianceTor')}
          icon={<ScrollTextIcon aria-hidden="true" />}
          description={requirements.rfpInTor ? t('torLeadWithRfp') : t('torLead')}
          panelClassName="flex flex-col gap-4"
          footer={
            parts.tor.length + parts.notice.length === 0 ? undefined : (
              <CheckLink tenderId={tenderId} />
            )
          }
        >
          {requirements.torSource === 'form' ? (
            <Alert data-tor-form="">
              <InfoIcon aria-hidden="true" />
              <AlertDescription className="text-foreground">
                {check('torFromForm')}
              </AlertDescription>
            </Alert>
          ) : null}
          {requirements.torSource === null ? (
            <Alert variant="warning" data-no-tor="">
              <TriangleAlertIcon aria-hidden="true" />
              <AlertDescription className="text-foreground">{check('noTor')}</AlertDescription>
            </Alert>
          ) : null}
          {parts.tor.length === 0 ? null : <RequirementList groups={parts.tor} prefix="tor" />}
        </OpportunityBlock>
      ) : null}
    </>
  );
}
