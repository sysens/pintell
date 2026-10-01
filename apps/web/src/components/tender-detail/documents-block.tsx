import type { DocumentState, TorInfo } from '@pintell/contracts';
import { FolderOpenIcon, GlobeIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { ExternalLink } from '@/components/common/external-link';
import type { DetailViewer } from '@/lib/tenders/opportunity-blocks';
import type { DocumentGroup } from '@/lib/tenders/opportunity-rows';

import { DocumentRow } from './document-row';
import { OpportunityBlock } from './opportunity-block';
import { TorDetails } from './tor-card';

/** A cited page's address without its scheme, which is how a reader recognises one. */
function shortAddress(url: string): string {
  return url.replace(/^https?:\/\/(www\.)?/i, '').replace(/\/$/, '');
}

/** A web page the tender cites: never fetched, so it opens at its own address. */
function ReferenceLink({ document }: { document: DocumentState }) {
  const url = document.url;
  if (url === null) {
    return null;
  }
  return (
    <li className="flex min-w-0 items-start gap-2 text-xs">
      <GlobeIcon aria-hidden="true" className="text-muted-foreground mt-0.5 size-3.5 shrink-0" />
      <ExternalLink href={url} className="min-w-0">
        <span className="truncate" title={url}>
          {document.title ?? document.filename ?? shortAddress(url)}
        </span>
      </ExternalLink>
    </li>
  );
}

/**
 * The tender's documents by role — notice, Terms of Reference, RFP sections,
 * proposal templates, cited pages — each opening through a short-lived link.
 * Until a ToR is held, how to obtain it comes first.
 */
export function DocumentsBlock({
  groups,
  tor,
  tenderTitle,
  viewer,
}: {
  groups: DocumentGroup[];
  tor: TorInfo;
  /** For the subject of a ToR request e-mail. */
  tenderTitle: string;
  viewer: DetailViewer;
}) {
  const sections = useTranslations('webTenders.sections');
  const enums = useTranslations('enums');
  const torHeld = groups.some((group) => group.kind === 'tor');
  return (
    <OpportunityBlock
      id="documents"
      viewer={viewer}
      title={sections('documents')}
      icon={<FolderOpenIcon aria-hidden="true" />}
      panelClassName="flex flex-col gap-5"
    >
      {torHeld || tor.state === 'none' ? null : (
        <div className="border-b border-dashed pb-5 last:border-b-0 last:pb-0">
          <TorDetails tor={tor} title={tenderTitle} />
        </div>
      )}
      {groups.length === 0 ? null : (
        <div className="flex flex-col gap-5">
          {groups.map((group) => (
            <section
              key={group.kind}
              aria-labelledby={`documents-${group.kind}`}
              className="flex min-w-0 flex-col gap-2"
            >
              <h3 id={`documents-${group.kind}`} className="text-heading text-sm font-semibold">
                {enums(`documentKind.${group.kind}`)}{' '}
                <span className="text-muted-foreground font-normal tabular-nums">
                  ({group.documents.length})
                </span>
              </h3>
              <ul className="flex flex-col gap-2.5">
                {group.documents.map((document) =>
                  group.kind === 'reference_link' ? (
                    <ReferenceLink key={document.id} document={document} />
                  ) : (
                    <DocumentRow key={document.id} document={document} />
                  ),
                )}
              </ul>
            </section>
          ))}
        </div>
      )}
    </OpportunityBlock>
  );
}
