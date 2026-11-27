import { alertsApi, healthApi, organizationApi } from './modules/account.js';
import { complianceApi } from './modules/compliance.js';
import { consoleApi } from './modules/console/index.js';
import { contactApi } from './modules/contact.js';
import { documentsApi } from './modules/documents.js';
import { chatApi, expertsApi, searchApi } from './modules/knowledge.js';
import { marketApi, tendersApi } from './modules/tenders.js';
import { createTransport, type ApiClientOptions } from './transport.js';

/**
 * The typed Pintell API client shared by both front ends.
 *
 * Every successful response is validated against its `@pintell/contracts`
 * schema before it is returned; every failure rejects with `ApiRequestError`
 * (an aborted call rejects with the abort reason instead). Methods take an
 * optional `{ signal }` as their last argument.
 */
export function createApiClient(options: ApiClientOptions) {
  if (!/^https?:\/\//.test(options.baseUrl) && !options.baseUrl.startsWith('/')) {
    throw new TypeError('baseUrl must be an absolute http(s) URL or a root-relative path');
  }
  const transport = createTransport(options);
  const chat = chatApi(transport);
  const documents = documentsApi(transport);
  const market = marketApi(transport);
  const alerts = alertsApi(transport);
  return {
    health: healthApi(transport),
    tenders: tendersApi(transport),
    awards: market.awards,
    companies: market.companies,
    teamLeads: market.teamLeads,
    projects: market.projects,
    compliance: complianceApi(transport),
    documents,
    organization: organizationApi(transport),
    savedSearches: alerts.savedSearches,
    notifications: alerts.notifications,
    experts: expertsApi(transport),
    search: searchApi(transport),
    chat,
    console: consoleApi(transport),
    contact: contactApi(transport),
    /** Same as `chat.stream`: validated chat events as an async iterator. */
    streamChat: chat.stream,
    /** Same as `documents.torLetter`: validated letter events as an async iterator. */
    streamTorLetter: documents.torLetter,
  };
}

export type ApiClient = ReturnType<typeof createApiClient>;
