import type { ReactNode } from 'react';

import {
  blockAccess,
  type DetailViewer,
  type OpportunityBlockId,
} from '@/lib/tenders/opportunity-blocks';

import { PanelFrame, type PanelFrameProps } from './panel-frame';

export interface OpportunityBlockProps extends Omit<PanelFrameProps, 'id' | 'title'> {
  id: OpportunityBlockId;
  viewer: DetailViewer;
  title: string;
  /**
   * `panel`: a titled frame. `bare`: a plain named section, for a block that
   * draws its own chrome (the key facts grid in the header band).
   */
  chrome?: 'panel' | 'bare';
  /** What stands in for the content when the viewer gets a teaser; without one the block stays hidden. */
  teaser?: ReactNode;
}

/**
 * Every block of the opportunity page renders through here, so what a viewer
 * may see is decided in one place (`blockAccess`) and a block never decides
 * it for itself. Absent data is the caller's to handle: a block is only
 * rendered when it has something to show.
 */
export function OpportunityBlock({
  id,
  viewer,
  title,
  chrome = 'panel',
  teaser,
  children,
  className,
  ...frame
}: OpportunityBlockProps) {
  const access = blockAccess(id, viewer);
  if (access === 'hidden' || (access === 'teaser' && teaser === undefined)) {
    return null;
  }
  const content = access === 'teaser' ? teaser : children;
  if (chrome === 'bare') {
    return (
      <section id={id} aria-label={title} data-block={id} className={className}>
        {content}
      </section>
    );
  }
  return (
    <PanelFrame id={id} title={title} data-block={id} className={className} {...frame}>
      {content}
    </PanelFrame>
  );
}
