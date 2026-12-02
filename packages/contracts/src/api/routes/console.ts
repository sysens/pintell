import { API_PREFIX, pathSegment } from './product.js';

const CONSOLE = `${API_PREFIX}/console`;

const byId =
  (base: string) =>
  (id: string): string =>
    `${base}/${pathSegment(id)}`;

const partition = byId(`${CONSOLE}/partitions`);
const organization = byId(`${CONSOLE}/organizations`);
const notice = byId(`${CONSOLE}/notices`);
const requirement = byId(`${CONSOLE}/requirements`);
const requirementKey = byId(`${CONSOLE}/requirement-keys`);
const role = byId(`${CONSOLE}/access/roles`);
const consoleUser = byId(`${CONSOLE}/access/users`);
const summary = byId(`${CONSOLE}/summaries`);

/** Operator console routes (`/v1/console/*`), each gated by a console module. */
export const CONSOLE_ROUTES = {
  overview: `${CONSOLE}/overview`,
  system: `${CONSOLE}/system`,
  queues: `${CONSOLE}/queues`,
  job: (queue: string, id: string): string =>
    `${CONSOLE}/jobs/${pathSegment(queue)}/${pathSegment(id)}`,
  syncRuns: `${CONSOLE}/sync-runs`,
  mirror: `${CONSOLE}/mirror`,
  partitions: {
    list: `${CONSOLE}/partitions`,
    summary: `${CONSOLE}/partitions/summary`,
    rescan: `${CONSOLE}/partitions/rescan`,
    reset: (id: string): string => `${partition(id)}/reset`,
    run: (id: string): string => `${partition(id)}/run`,
  },
  actions: {
    sync: `${CONSOLE}/actions/sync`,
    backfill: `${CONSOLE}/actions/backfill`,
    enrich: `${CONSOLE}/actions/enrich`,
    extract: `${CONSOLE}/actions/extract`,
    sourceLogos: `${CONSOLE}/actions/source-logos`,
    prune: `${CONSOLE}/actions/prune`,
    harvest: `${CONSOLE}/actions/harvest`,
    classify: `${CONSOLE}/actions/classify`,
    reindex: `${CONSOLE}/actions/reindex`,
    neighbours: `${CONSOLE}/actions/neighbours`,
  },
  harvest: `${CONSOLE}/harvest`,
  classification: `${CONSOLE}/classification`,
  organizations: {
    list: `${CONSOLE}/organizations`,
    detail: organization,
    questions: (id: string): string => `${organization(id)}/questions`,
    profile: (id: string): string => `${organization(id)}/profile`,
    review: `${CONSOLE}/organizations/review`,
  },
  quotaPolicy: `${CONSOLE}/quota-policy`,
  explorer: {
    projects: `${CONSOLE}/explorer/projects`,
    project: byId(`${CONSOLE}/explorer/projects`),
    projectDocuments: (id: string): string =>
      `${byId(`${CONSOLE}/explorer/projects`)(id)}/documents`,
    notice: byId(`${CONSOLE}/explorer/notices`),
    noticeRuns: (id: string): string => `${byId(`${CONSOLE}/explorer/notices`)(id)}/runs`,
    document: byId(`${CONSOLE}/explorer/documents`),
  },
  documents: {
    list: `${CONSOLE}/documents`,
  },
  notices: {
    list: `${CONSOLE}/notices`,
    detail: notice,
    resanitize: (id: string): string => `${notice(id)}/resanitize`,
    options: `${CONSOLE}/notices/options`,
    /** `POST` the list to create a manual notice; `PUT`/`DELETE` the detail to edit or remove one. */
    duplicates: `${CONSOLE}/notices/duplicates`,
    manual: (id: string): string => `${notice(id)}/manual`,
    uploads: (id: string): string => `${notice(id)}/uploads`,
    completeUpload: (id: string, documentId: string): string =>
      `${notice(id)}/uploads/${pathSegment(documentId)}/complete`,
    document: (id: string, documentId: string): string =>
      `${notice(id)}/documents/${pathSegment(documentId)}`,
  },
  requirements: {
    list: `${CONSOLE}/requirements`,
    review: (id: string): string => `${requirement(id)}/review`,
    notices: `${CONSOLE}/requirements/notices`,
  },
  summaries: {
    list: `${CONSOLE}/summaries`,
    detail: summary,
    review: (noticeId: string): string => `${summary(noticeId)}/review`,
  },
  requirementKeys: {
    list: `${CONSOLE}/requirement-keys`,
    detail: requirementKey,
    merge: (key: string): string => `${requirementKey(key)}/merge`,
  },
  compliance: `${CONSOLE}/compliance`,
  aiUsage: `${CONSOLE}/ai-usage`,
  radar: `${CONSOLE}/radar`,
  index: `${CONSOLE}/index`,
  categories: {
    export: `${CONSOLE}/categories/export`,
    import: `${CONSOLE}/categories/import`,
  },
  access: {
    roles: `${CONSOLE}/access/roles`,
    role,
    roleMembers: (id: string): string => `${role(id)}/members`,
    roleMember: (id: string, userId: string): string =>
      `${role(id)}/members/${pathSegment(userId)}`,
    users: `${CONSOLE}/access/users`,
    superAdmin: (userId: string): string => `${consoleUser(userId)}/super-admin`,
    deactivate: (userId: string): string => `${consoleUser(userId)}/deactivate`,
    reactivate: (userId: string): string => `${consoleUser(userId)}/reactivate`,
  },
  experts: {
    list: `${CONSOLE}/experts`,
    detail: byId(`${CONSOLE}/experts`),
    photoUpload: `${CONSOLE}/experts/photo-upload`,
    match: `${CONSOLE}/experts/match`,
  },
  expertCategories: {
    list: `${CONSOLE}/expert-categories`,
    detail: byId(`${CONSOLE}/expert-categories`),
  },
  terms: `${CONSOLE}/terms`,
  audit: `${CONSOLE}/audit`,
} as const;
