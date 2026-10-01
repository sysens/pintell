import { ensureError } from '@pintell/contracts';
import { grpc } from '@permify/permify-node';

import { toAuthzError } from './errors.js';
import {
  type CheckInput,
  isAllowed,
  type LookupEntitiesInput,
  type LookupSubjectsInput,
  type RelationshipFilter,
  toAttribute,
  toCheckRequest,
  toLookupEntityRequest,
  toLookupSubjectRequest,
  toTupleFilter,
  toTuples,
} from './mapping.js';
import type { AttributeWrite, EntityType, RelationshipTuple } from './model.js';
import type { PermifyCallOptions, PermifyTransport } from './transport.js';

export interface AuthzConfig {
  /** `host:port` of Permify's gRPC listener. */
  readonly endpoint: string;
  readonly tenantId: string;
  /** Plaintext gRPC; only inside a private network. */
  readonly insecure: boolean;
  /** Deadline of each call. A check that cannot answer in time is denied upstream. */
  readonly timeoutMs: number;
  /** Pre-shared key when Permify runs with `authn.preshared` enabled. */
  readonly token?: string | undefined;
  /** Graph traversal depth for checks and lookups (Permify minimum: 3). */
  readonly depth?: number;
}

export interface Page {
  readonly ids: string[];
  /** Pass back as `continuousToken` for the next page; null on the last page. */
  readonly continuousToken: string | null;
}

export interface WriteResult {
  /** Pass to later reads as `snapToken` to see this write (read-your-writes). */
  readonly snapToken: string;
}

export interface Authz {
  readonly tenantId: string;
  check<Entity extends EntityType>(input: CheckInput<Entity>): Promise<boolean>;
  lookupEntityIds<Entity extends EntityType>(input: LookupEntitiesInput<Entity>): Promise<Page>;
  lookupSubjectIds<Entity extends EntityType>(input: LookupSubjectsInput<Entity>): Promise<Page>;
  writeRelationships(tuples: readonly RelationshipTuple[]): Promise<WriteResult>;
  deleteRelationships<Entity extends EntityType>(
    filter: RelationshipFilter<Entity>,
  ): Promise<WriteResult>;
  writeAttributes(attributes: readonly AttributeWrite[]): Promise<WriteResult>;
  /** Head schema version of the tenant, or null before any schema was written. */
  readSchemaVersion(): Promise<string | null>;
}

const DEFAULT_DEPTH = 20;
const TENANT_PATTERN = /^[a-zA-Z0-9-,]{1,64}$/;

/** Opens a gRPC channel to Permify. The channel connects lazily on the first call. */
export function createPermifyTransport(
  config: Pick<AuthzConfig, 'endpoint' | 'insecure' | 'token'>,
): PermifyTransport {
  const interceptors =
    config.token === undefined ? [] : [grpc.newAccessTokenInterceptor(config.token)];
  return grpc.newClient(
    { endpoint: config.endpoint, cert: null, pk: null, certChain: null, insecure: config.insecure },
    ...interceptors,
  );
}

/**
 * Runs one Permify call under a deadline and turns every failure into an
 * `AuthzUnavailableError`, so callers handle exactly one error type.
 */
export async function withDeadline<Result>(
  operation: string,
  timeoutMs: number,
  call: (options: PermifyCallOptions) => Promise<Result>,
): Promise<Result> {
  try {
    return await call({ signal: AbortSignal.timeout(timeoutMs) });
  } catch (error) {
    throw toAuthzError(operation, ensureError(error));
  }
}

function page(ids: string[], token: string): Page {
  return { ids, continuousToken: token === '' ? null : token };
}

/** A typed client over an existing transport (tests, or a shared channel). */
export function createAuthzFromTransport(
  transport: PermifyTransport,
  config: Pick<AuthzConfig, 'tenantId' | 'timeoutMs' | 'depth'>,
): Authz {
  const { tenantId, timeoutMs } = config;
  const depth = config.depth ?? DEFAULT_DEPTH;
  if (!TENANT_PATTERN.test(tenantId)) {
    throw new RangeError(`Invalid Permify tenant id "${tenantId}".`);
  }
  if (!Number.isInteger(depth) || depth < 3) {
    throw new RangeError('Permify traversal depth must be an integer of at least 3.');
  }
  if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) {
    throw new RangeError('Permify timeout must be a positive number of milliseconds.');
  }

  return {
    tenantId,

    async check(input) {
      const request = toCheckRequest(tenantId, input, depth);
      const response = await withDeadline('check', timeoutMs, (options) =>
        transport.permission.check(request, options),
      );
      return isAllowed(response.can);
    },

    async lookupEntityIds(input) {
      const request = toLookupEntityRequest(tenantId, input, depth);
      const response = await withDeadline('lookupEntity', timeoutMs, (options) =>
        transport.permission.lookupEntity(request, options),
      );
      return page(response.entityIds, response.continuousToken);
    },

    async lookupSubjectIds(input) {
      const request = toLookupSubjectRequest(tenantId, input, depth);
      const response = await withDeadline('lookupSubject', timeoutMs, (options) =>
        transport.permission.lookupSubject(request, options),
      );
      return page(response.subjectIds, response.continuousToken);
    },

    async writeRelationships(tuples) {
      const request = { tenantId, metadata: { schemaVersion: '' }, tuples: toTuples(tuples) };
      const response = await withDeadline('writeRelationships', timeoutMs, (options) =>
        transport.data.writeRelationships(request, options),
      );
      return { snapToken: response.snapToken };
    },

    async deleteRelationships(filter) {
      const request = { tenantId, filter: toTupleFilter(filter) };
      const response = await withDeadline('deleteRelationships', timeoutMs, (options) =>
        transport.data.deleteRelationships(request, options),
      );
      return { snapToken: response.snapToken };
    },

    async writeAttributes(attributes) {
      if (attributes.length === 0) {
        throw new RangeError('An attribute write carries at least one attribute.');
      }
      const request = {
        tenantId,
        metadata: { schemaVersion: '' },
        tuples: [],
        attributes: attributes.map(toAttribute),
      };
      const response = await withDeadline('writeAttributes', timeoutMs, (options) =>
        transport.data.write(request, options),
      );
      return { snapToken: response.snapToken };
    },

    async readSchemaVersion() {
      const response = await withDeadline('readSchemaVersion', timeoutMs, (options) =>
        transport.schema.list({ tenantId, pageSize: 1, continuousToken: '' }, options),
      );
      return response.head === '' ? null : response.head;
    },
  };
}

/**
 * The Permify client for apps: `check`, lookups and relationship/attribute
 * writes, each with a deadline and one error type (`AuthzUnavailableError`).
 */
export function createAuthz(config: AuthzConfig): Authz {
  return createAuthzFromTransport(createPermifyTransport(config), config);
}
