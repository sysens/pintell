import type { ConsoleModule } from '@pintell/contracts';

/**
 * Paths between the content screens (notices, documents, explorer, review). Ids are
 * encoded even though the contract schemas keep them URL-safe, so a link never depends
 * on that staying true.
 */

type Query = Readonly<Record<string, string | undefined>>;

function withQuery(path: string, query: Query): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined) {
      params.set(key, value);
    }
  }
  const search = params.toString();
  return search === '' ? path : `${path}?${search}`;
}

export const EXPLORER_HREF = '/explorer';
export const REVIEW_QUEUE_HREF = '/review/queue';

export function explorerProjectHref(projectId: string): string {
  return `/explorer/projects/${encodeURIComponent(projectId)}`;
}

/** `project` names the project the operator came through, for the breadcrumb. */
export function explorerNoticeHref(noticeId: string, projectId?: string): string {
  return withQuery(`/explorer/notices/${encodeURIComponent(noticeId)}`, { project: projectId });
}

export interface DocumentContext {
  noticeId?: string | undefined;
  projectId?: string | undefined;
}

export function explorerDocumentHref(documentId: string, context: DocumentContext = {}): string {
  return withQuery(`/explorer/documents/${encodeURIComponent(documentId)}`, {
    notice: context.noticeId,
    project: context.projectId,
  });
}

export function noticeInspectorHref(noticeId: string): string {
  return `/notices/${encodeURIComponent(noticeId)}`;
}

/**
 * Where a notice id leads for this operator: the notice inspector with `notices`, the
 * explorer with `explorer`, otherwise nowhere (the id stays plain text).
 */
export function noticeTarget(
  noticeId: string,
  canOpen: (module: ConsoleModule) => boolean,
): string | null {
  if (canOpen('notices')) {
    return noticeInspectorHref(noticeId);
  }
  if (canOpen('explorer')) {
    return explorerNoticeHref(noticeId);
  }
  return null;
}

export function reviewHref(filter: { noticeId?: string; documentId?: string }): string {
  return withQuery('/review', filter);
}

export function documentsHref(filter: { noticeId?: string; projectId?: string }): string {
  return withQuery('/documents', filter);
}

export function noticesHref(filter: { projectId?: string }): string {
  return withQuery('/notices', filter);
}

export function organizationHref(organizationId: string): string {
  return `/organizations/${encodeURIComponent(organizationId)}`;
}
