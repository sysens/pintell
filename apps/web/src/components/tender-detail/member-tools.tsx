import type { TenderComplianceSummary } from '@pintell/contracts';
import { Badge, cn, IconTile } from '@pintell/ui';
import {
  BriefcaseBusinessIcon,
  ChevronRightIcon,
  FileCheck2Icon,
  HandshakeIcon,
  LockIcon,
  MailIcon,
  TrophyIcon,
  UserSearchIcon,
  type LucideIcon,
} from 'lucide-react';
import { useTranslations } from 'next-intl';

import { Link } from '@/i18n/navigation';
import type { DetailViewer } from '@/lib/tenders/opportunity-blocks';
import { routes } from '@/lib/routes';
import type { TenderTool } from '@/lib/tenders/tender-slug';

import { OpportunityBlock } from './opportunity-block';

interface ToolLink {
  tool: TenderTool;
  icon: LucideIcon;
  label: 'compliance' | 'similarAwards' | 'experts' | 'torLetter' | 'partners';
  hint: 'complianceHint' | 'similarAwardsHint' | 'expertsHint' | 'torLetterHint' | 'partnersHint';
}

/** Member pages of one tender, in the order a bid team uses them. */
const TOOLS: readonly ToolLink[] = [
  { tool: 'compliance', icon: FileCheck2Icon, label: 'compliance', hint: 'complianceHint' },
  { tool: 'similar-awards', icon: TrophyIcon, label: 'similarAwards', hint: 'similarAwardsHint' },
  { tool: 'experts', icon: UserSearchIcon, label: 'experts', hint: 'expertsHint' },
  { tool: 'partners', icon: HandshakeIcon, label: 'partners', hint: 'partnersHint' },
  { tool: 'tor-letter', icon: MailIcon, label: 'torLetter', hint: 'torLetterHint' },
];

/**
 * The bid workspace: entry points to the member tools of this tender, the
 * eligibility check first and widest. Anonymous visitors see them too (they
 * lead to sign-in), so the value of membership is visible.
 */
export function MemberTools({
  tenderId,
  compliance,
  viewer,
}: {
  tenderId: string;
  /** Extraction state and counts; members only. */
  compliance: TenderComplianceSummary | null;
  viewer: DetailViewer;
}) {
  const member = viewer === 'member';
  const t = useTranslations('webTenders.tools');
  const sections = useTranslations('webTenders.sections');
  const workspace = useTranslations('webTenders.workspace');
  const enums = useTranslations('enums');
  return (
    <OpportunityBlock
      id="workspace"
      viewer={viewer}
      title={sections('workspace')}
      icon={<BriefcaseBusinessIcon aria-hidden="true" />}
      description={workspace('lead')}
      footer={member ? undefined : t('signInHint')}
    >
      <ul className="grid gap-3 sm:grid-cols-2">
        {TOOLS.map((item, index) => (
          <li key={item.tool} className={cn(index === 0 && 'sm:col-span-2')}>
            <Link
              href={routes.tenderTool(tenderId, item.tool)}
              className="group hover:border-border-strong hover:bg-accent/40 focus-visible:ring-ring flex h-full items-start gap-3 rounded-lg border p-3.5 transition-colors duration-150 outline-none focus-visible:ring-2"
            >
              <IconTile
                aria-hidden="true"
                variant="soft"
                size={index === 0 ? 'lg' : 'default'}
                className="text-primary"
              >
                <item.icon />
              </IconTile>
              <span className="flex min-w-0 flex-1 flex-col gap-1">
                <span className="text-heading group-hover:text-link text-sm font-semibold">
                  {t(item.label)}
                </span>
                <span className="text-muted-foreground text-xs leading-relaxed">
                  {t(item.hint)}
                </span>
                {item.tool === 'compliance' && compliance !== null ? (
                  <span className="flex flex-wrap gap-1.5 pt-1">
                    <Badge variant="outline" radius="full">
                      {t('extraction', { state: enums(`extractionState.${compliance.state}`) })}
                    </Badge>
                    {compliance.requirements > 0 ? (
                      <Badge variant="primary-light" radius="full">
                        {t('requirements', { count: compliance.requirements })}
                      </Badge>
                    ) : null}
                  </span>
                ) : null}
                {member ? null : (
                  <span className="text-muted-foreground flex items-center gap-1 pt-0.5 text-[0.6875rem] font-semibold">
                    <LockIcon aria-hidden="true" className="size-3" />
                    {workspace('membersOnly')}
                  </span>
                )}
              </span>
              <ChevronRightIcon
                aria-hidden="true"
                className="text-muted-foreground group-hover:text-link mt-0.5 size-4 shrink-0 transition-transform duration-150 group-hover:translate-x-px"
              />
            </Link>
          </li>
        ))}
      </ul>
    </OpportunityBlock>
  );
}
