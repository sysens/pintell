import {
  EXPLORER_HREF,
  explorerNoticeHref,
  explorerProjectHref,
} from '@/features/content-shared/links';

/**
 * Project → notice → document, top down (legacy D26). Each level is its own route, and
 * the way down is carried in `?project=` / `?notice=` so the trail can lead back up
 * without the operator carrying ids by hand.
 */
export type ExplorerLevel = 'projects' | 'project' | 'notice' | 'document';

export type ExplorerLocation =
  | { level: 'projects' }
  | { level: 'project'; projectId: string }
  | { level: 'notice'; noticeId: string; projectId?: string | undefined }
  | {
      level: 'document';
      documentId: string;
      noticeId?: string | undefined;
      projectId?: string | undefined;
    };

export interface ExplorerCrumb {
  level: ExplorerLevel;
  /** The id the crumb stands for; null for the project list. */
  id: string | null;
  /** Null for the current page, which is not a link. */
  href: string | null;
}

/** The trail from the project list down to `location`; the last crumb is the current page. */
export function buildExplorerTrail(location: ExplorerLocation): ExplorerCrumb[] {
  const crumbs: ExplorerCrumb[] = [{ level: 'projects', id: null, href: EXPLORER_HREF }];
  switch (location.level) {
    case 'projects':
      break;
    case 'project':
      crumbs.push({
        level: 'project',
        id: location.projectId,
        href: explorerProjectHref(location.projectId),
      });
      break;
    case 'notice':
      if (location.projectId !== undefined) {
        crumbs.push({
          level: 'project',
          id: location.projectId,
          href: explorerProjectHref(location.projectId),
        });
      }
      crumbs.push({
        level: 'notice',
        id: location.noticeId,
        href: explorerNoticeHref(location.noticeId, location.projectId),
      });
      break;
    case 'document':
      if (location.projectId !== undefined) {
        crumbs.push({
          level: 'project',
          id: location.projectId,
          href: explorerProjectHref(location.projectId),
        });
      }
      if (location.noticeId !== undefined) {
        crumbs.push({
          level: 'notice',
          id: location.noticeId,
          href: explorerNoticeHref(location.noticeId, location.projectId),
        });
      }
      crumbs.push({ level: 'document', id: location.documentId, href: null });
      break;
  }
  const last = crumbs.at(-1);
  if (last !== undefined) {
    last.href = null;
  }
  return crumbs;
}

/**
 * The context a page shows in its trail: the id from the URL when the record confirms it
 * (a document lists every notice linking it), else the record's only candidate, else none.
 * A hand-edited parameter therefore never puts a stranger in the trail.
 */
export function pickContext(
  fromUrl: string | undefined,
  candidates: readonly string[],
): string | undefined {
  if (fromUrl !== undefined && candidates.includes(fromUrl)) {
    return fromUrl;
  }
  return candidates.length === 1 ? candidates[0] : undefined;
}
