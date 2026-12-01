/**
 * The blocks of the opportunity page, in page order. Each id is the block's
 * anchor on the page and the key an access rule is written against, so ids
 * are stable: rename one only together with every rule that names it.
 */
export const OPPORTUNITY_BLOCKS = [
  'key-facts',
  'submission',
  'scope',
  'compliance-notice',
  'compliance-tor',
  'evaluation',
  'key-experts',
  'cost-estimate',
  'award',
  'radar',
  'documents',
  'contacts',
  'project',
  'workspace',
  'original-notice',
] as const;
export type OpportunityBlockId = (typeof OPPORTUNITY_BLOCKS)[number];

/**
 * Who is reading. `member`: a confirmed organization's member, who receives
 * the full notice. `visitor`: anyone else — signed out, or signed in while the
 * organization awaits confirmation.
 */
export type DetailViewer = 'member' | 'visitor';

/** What a block shows: all of it, a teaser in its place, or nothing at all. */
export type BlockAccess = 'open' | 'teaser' | 'hidden';

/** Blocks every visitor sees in full: what the public preview carries, and the way into the tools. */
const PUBLIC_BLOCKS: ReadonlySet<OpportunityBlockId> = new Set(['key-facts', 'workspace']);
/** Blocks a visitor sees a teaser of: the scope, as the notice's published opening. */
const TEASER_BLOCKS: ReadonlySet<OpportunityBlockId> = new Set(['scope']);

/**
 * The one access decision of the page: every block asks it before rendering.
 * Members see every block; visitors see the public ones, the teasers, and
 * nothing of the member blocks.
 */
export function blockAccess(block: OpportunityBlockId, viewer: DetailViewer): BlockAccess {
  if (viewer === 'member' || PUBLIC_BLOCKS.has(block)) {
    return 'open';
  }
  return TEASER_BLOCKS.has(block) ? 'teaser' : 'hidden';
}

/**
 * The blocks to list in the page navigation: those with something to show,
 * that the viewer may see, in page order. The key facts sit in the header
 * band and are not a navigation stop.
 */
export function blockOutline(
  present: ReadonlySet<OpportunityBlockId>,
  viewer: DetailViewer,
): OpportunityBlockId[] {
  return OPPORTUNITY_BLOCKS.filter(
    (block) =>
      block !== 'key-facts' && present.has(block) && blockAccess(block, viewer) !== 'hidden',
  );
}
