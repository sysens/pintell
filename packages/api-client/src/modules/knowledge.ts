import {
  API_ROUTES,
  chatAnswerSchema,
  conversationListResponseSchema,
  conversationMessagesResponseSchema,
  conversationSchema,
  expertFacetResponseSchema,
  expertListResponseSchema,
  expertSchema,
  expertTaxonomySchema,
  searchResponseSchema,
  searchSourceSchema,
  type ChatAnswer,
  type ChatStreamEvent,
  type chatStreamBodySchema,
  type Conversation,
  type conversationListQuerySchema,
  type ConversationListResponse,
  type conversationMessagesQuerySchema,
  type ConversationMessagesResponse,
  type Expert,
  type expertDirectoryFacetQuerySchema,
  type expertDirectoryQuerySchema,
  type ExpertFacet,
  type expertFacetQuerySchema,
  type ExpertFacetResponse,
  type ExpertListResponse,
  type ExpertLookupRequestResponse,
  expertLookupRequestResponseSchema,
  type ExpertLookupResponse,
  expertLookupResponseSchema,
  type ExpertTaxonomy,
  type renameConversationBodySchema,
  type searchBodySchema,
  type SearchResponse,
  type SearchSource,
} from '@pintell/contracts';

import { streamChat } from '../streams.js';
import type { CallOptions, Transport } from '../transport.js';
import type { BodyOf, QueryOf } from '../types.js';

export type ExpertListParams = QueryOf<typeof expertDirectoryQuerySchema>;
/** The console's filter state, with one language. */
export type ExpertFacetQueryParams = QueryOf<typeof expertFacetQuerySchema>;
/** The member directory's filter state, with several languages. */
export type ExpertDirectoryFacetParams = QueryOf<typeof expertDirectoryFacetQuerySchema>;
export type SearchInput = BodyOf<typeof searchBodySchema>;
export type ChatStreamInput = BodyOf<typeof chatStreamBodySchema>;
export type ConversationListParams = QueryOf<typeof conversationListQuerySchema>;
export type ConversationMessagesParams = QueryOf<typeof conversationMessagesQuerySchema>;
export type RenameConversationInput = BodyOf<typeof renameConversationBodySchema>;

/** The expert directory. */
export function expertsApi(t: Transport) {
  return {
    list: (query: ExpertListParams = {}, options?: CallOptions): Promise<ExpertListResponse> =>
      t.json(
        { method: 'GET', path: API_ROUTES.experts.list, query, signal: options?.signal },
        expertListResponseSchema,
      ),
    facet: (
      facet: ExpertFacet,
      query: ExpertFacetQueryParams | ExpertDirectoryFacetParams = {},
      options?: CallOptions,
    ): Promise<ExpertFacetResponse> =>
      t.json(
        { method: 'GET', path: API_ROUTES.experts.facet(facet), query, signal: options?.signal },
        expertFacetResponseSchema,
      ),
    get: (id: string, options?: CallOptions): Promise<Expert> =>
      t.json(
        { method: 'GET', path: API_ROUTES.experts.detail(id), signal: options?.signal },
        expertSchema,
      ),
    taxonomy: (options?: CallOptions): Promise<ExpertTaxonomy> =>
      t.json(
        { method: 'GET', path: API_ROUTES.experts.taxonomy, signal: options?.signal },
        expertTaxonomySchema,
      ),
    /** What a lookup found about the expert's present work and contacts, and whether one may be asked. */
    lookup: (id: string, options?: CallOptions): Promise<ExpertLookupResponse> =>
      t.json(
        { method: 'GET', path: API_ROUTES.experts.lookup(id), signal: options?.signal },
        expertLookupResponseSchema,
      ),
    /** Asks for the expert to be looked up; the answer says whether a lookup was queued. */
    requestLookup: (id: string, options?: CallOptions): Promise<ExpertLookupRequestResponse> =>
      t.json(
        { method: 'POST', path: API_ROUTES.experts.lookup(id), signal: options?.signal },
        expertLookupRequestResponseSchema,
      ),
  };
}

/** Hybrid search over notices, documents and awards. */
export function searchApi(t: Transport) {
  return {
    query: (body: SearchInput, options?: CallOptions): Promise<SearchResponse> =>
      t.json(
        { method: 'POST', path: API_ROUTES.search.query, body, signal: options?.signal },
        searchResponseSchema,
      ),
    /** The canonical text a text citation's offsets index. */
    source: (chunkId: string, options?: CallOptions): Promise<SearchSource> =>
      t.json(
        {
          method: 'GET',
          path: API_ROUTES.search.source,
          query: { chunkId },
          signal: options?.signal,
        },
        searchSourceSchema,
      ),
  };
}

/** Cited answers and the saved threads they belong to. */
export function chatApi(t: Transport) {
  return {
    /** One question answered in one response: the stored answer and its thread. */
    ask: (body: ChatStreamInput, options?: CallOptions): Promise<ChatAnswer> =>
      t.json(
        { method: 'POST', path: API_ROUTES.chat.ask, body, signal: options?.signal },
        chatAnswerSchema,
      ),
    stream: (
      body: ChatStreamInput,
      options?: CallOptions,
    ): AsyncGenerator<ChatStreamEvent, void, undefined> => streamChat(t, body, options),
    conversations: (
      query: ConversationListParams = {},
      options?: CallOptions,
    ): Promise<ConversationListResponse> =>
      t.json(
        { method: 'GET', path: API_ROUTES.chat.conversations, query, signal: options?.signal },
        conversationListResponseSchema,
      ),
    conversation: (id: string, options?: CallOptions): Promise<Conversation> =>
      t.json(
        { method: 'GET', path: API_ROUTES.chat.conversation(id), signal: options?.signal },
        conversationSchema,
      ),
    rename: (
      id: string,
      body: RenameConversationInput,
      options?: CallOptions,
    ): Promise<Conversation> =>
      t.json(
        { method: 'PATCH', path: API_ROUTES.chat.conversation(id), body, signal: options?.signal },
        conversationSchema,
      ),
    remove: (id: string, options?: CallOptions): Promise<void> =>
      t.empty({
        method: 'DELETE',
        path: API_ROUTES.chat.conversation(id),
        signal: options?.signal,
      }),
    /** Newest page first; items inside a page are oldest first. Follow `nextCursor` backwards. */
    messages: (
      id: string,
      query: ConversationMessagesParams = {},
      options?: CallOptions,
    ): Promise<ConversationMessagesResponse> =>
      t.json(
        { method: 'GET', path: API_ROUTES.chat.messages(id), query, signal: options?.signal },
        conversationMessagesResponseSchema,
      ),
  };
}

export type ExpertsApi = ReturnType<typeof expertsApi>;
export type SearchApi = ReturnType<typeof searchApi>;
export type ChatApi = ReturnType<typeof chatApi>;
