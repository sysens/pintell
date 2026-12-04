import type { SyncedSource } from '../../enums/tenders.js';
import type { ExpertFacet } from '../experts/directory.js';

/** Every route is versioned under this prefix. */
export const API_PREFIX = '/v1';

/** Encodes one path segment; ids are opaque and may contain `:` or `.`. */
export function pathSegment(value: string): string {
  return encodeURIComponent(value);
}

const tender = (id: string): string => `${API_PREFIX}/tenders/${pathSegment(id)}`;
const document = (id: string): string => `${API_PREFIX}/documents/${pathSegment(id)}`;
const conversation = (id: string): string => `${API_PREFIX}/chat/conversations/${pathSegment(id)}`;

/** Public, member and organization routes (everything outside `/v1/console`). */
export const PRODUCT_ROUTES = {
  health: {
    live: `${API_PREFIX}/health/live`,
    ready: `${API_PREFIX}/health/ready`,
  },
  tenders: {
    list: `${API_PREFIX}/tenders`,
    facets: `${API_PREFIX}/tenders/facets`,
    authorities: `${API_PREFIX}/tenders/authorities`,
    stats: `${API_PREFIX}/tenders/stats`,
    detail: tender,
    documents: (id: string): string => `${tender(id)}/documents`,
    similarAwards: (id: string): string => `${tender(id)}/similar-awards`,
    radar: (id: string): string => `${tender(id)}/radar`,
    requirements: (id: string): string => `${tender(id)}/requirements`,
    experts: (id: string): string => `${tender(id)}/experts`,
    summary: (id: string): string => `${tender(id)}/summary`,
    analysis: (id: string): string => `${tender(id)}/analysis`,
    jvSimulation: (id: string): string => `${tender(id)}/jv-simulation`,
    similarity: (id: string): string => `${tender(id)}/similarity`,
    assessment: (id: string): string => `${tender(id)}/assessment`,
    declarations: (id: string): string => `${tender(id)}/declarations`,
    match: (id: string): string => `${tender(id)}/match`,
    source: (id: string): string => `${tender(id)}/source`,
    uploads: (id: string): string => `${tender(id)}/uploads`,
    completeUpload: (id: string, documentId: string): string =>
      `${tender(id)}/uploads/${pathSegment(documentId)}/complete`,
    uploadUrl: (id: string): string => `${tender(id)}/uploads/url`,
    torRequestLetter: (id: string): string => `${tender(id)}/tor-request-letter`,
    partners: (id: string): string => `${tender(id)}/partners`,
  },
  documents: {
    detail: document,
    file: (id: string): string => `${document(id)}/file`,
  },
  recommendations: `${API_PREFIX}/recommendations`,
  awards: {
    list: `${API_PREFIX}/awards`,
  },
  companies: {
    list: `${API_PREFIX}/companies`,
    detail: (slug: string): string => `${API_PREFIX}/companies/${pathSegment(slug)}`,
    radar: (slug: string): string => `${API_PREFIX}/companies/${pathSegment(slug)}/radar`,
  },
  teamLeads: {
    list: `${API_PREFIX}/team-leads`,
    detail: (slug: string): string => `${API_PREFIX}/team-leads/${pathSegment(slug)}`,
  },
  projects: {
    detail: (id: string): string => `${API_PREFIX}/projects/${pathSegment(id)}`,
    radar: (id: string): string => `${API_PREFIX}/projects/${pathSegment(id)}/radar`,
  },
  sources: {
    /** The bank's logo as an image, from our own storage (public). */
    logo: (source: SyncedSource): string => `${API_PREFIX}/sources/${pathSegment(source)}/logo`,
  },
  me: `${API_PREFIX}/me`,
  organization: {
    profile: `${API_PREFIX}/organization/profile`,
    usage: `${API_PREFIX}/organization/usage`,
    evidence: `${API_PREFIX}/organization/evidence`,
    evidenceDetail: (id: string): string =>
      `${API_PREFIX}/organization/evidence/${pathSegment(id)}`,
    evidenceComplete: (id: string): string =>
      `${API_PREFIX}/organization/evidence/${pathSegment(id)}/complete`,
    evidenceFile: (id: string): string =>
      `${API_PREFIX}/organization/evidence/${pathSegment(id)}/file`,
    partners: `${API_PREFIX}/organization/partners`,
    /** GET: the saved partners against the debarment lists; POST: typed names. */
    partnerScreening: `${API_PREFIX}/organization/partners/screening`,
    expertSearches: `${API_PREFIX}/organization/expert-searches`,
    expertSearch: (id: string): string =>
      `${API_PREFIX}/organization/expert-searches/${pathSegment(id)}`,
    expertSearchComplete: (id: string): string =>
      `${API_PREFIX}/organization/expert-searches/${pathSegment(id)}/complete`,
    expertSearchEvidence: (id: string, positionId: string): string =>
      `${API_PREFIX}/organization/expert-searches/${pathSegment(id)}/positions/${pathSegment(positionId)}/evidence`,
    expertSearchRequirements: (id: string, positionId: string): string =>
      `${API_PREFIX}/organization/expert-searches/${pathSegment(id)}/positions/${pathSegment(positionId)}/requirements`,
    screening: `${API_PREFIX}/organization/screening`,
    partnerDetail: (id: string): string => `${API_PREFIX}/organization/partners/${pathSegment(id)}`,
  },
  experts: {
    list: `${API_PREFIX}/experts`,
    taxonomy: `${API_PREFIX}/experts/taxonomy`,
    facet: (facet: ExpertFacet): string => `${API_PREFIX}/experts/facets/${pathSegment(facet)}`,
    detail: (id: string): string => `${API_PREFIX}/experts/${pathSegment(id)}`,
    lookup: (id: string): string => `${API_PREFIX}/experts/${pathSegment(id)}/lookup`,
  },
  search: {
    query: `${API_PREFIX}/search`,
    source: `${API_PREFIX}/search/source`,
  },
  chat: {
    /** The same turn as `stream`, answered once it is stored (legacy `POST /api/v1/chat/`). */
    ask: `${API_PREFIX}/chat`,
    stream: `${API_PREFIX}/chat/stream`,
    conversations: `${API_PREFIX}/chat/conversations`,
    conversation,
    messages: (id: string): string => `${conversation(id)}/messages`,
  },
  savedSearches: {
    list: `${API_PREFIX}/saved-searches`,
    detail: (id: string): string => `${API_PREFIX}/saved-searches/${pathSegment(id)}`,
  },
  notifications: {
    list: `${API_PREFIX}/notifications`,
    read: `${API_PREFIX}/notifications/read`,
  },
  webhooks: {
    clerk: `${API_PREFIX}/webhooks/clerk`,
  },
  /** The public contact form of the closed site's welcome page. */
  contactRequests: `${API_PREFIX}/contact-requests`,
} as const;
