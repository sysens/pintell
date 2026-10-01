/**
 * The Permify gRPC surface this package calls, described structurally. The
 * real client (`createPermifyTransport`) and test doubles both implement it,
 * and nothing public here depends on the permify-node type declarations.
 * Field names are Permify's protobuf names.
 */

export interface PermifyCallOptions {
  readonly signal?: AbortSignal;
}

export interface PermifyEntity {
  readonly type: string;
  readonly id: string;
}

export interface PermifySubject {
  readonly type: string;
  readonly id: string;
  /** Empty for a plain subject; `member` for `console_role:x#member`. */
  readonly relation: string;
}

export interface PermifyReadMetadata {
  readonly schemaVersion: string;
  readonly snapToken: string;
  readonly depth: number;
}

export interface PermifyWriteMetadata {
  readonly schemaVersion: string;
}

export interface PermifyTuple {
  readonly entity: PermifyEntity;
  readonly relation: string;
  readonly subject: PermifySubject;
}

export interface PermifyTupleFilter {
  readonly entity: { readonly type: string; readonly ids: string[] };
  readonly relation: string;
  readonly subject:
    { readonly type: string; readonly ids: string[]; readonly relation: string } | undefined;
}

export interface PermifyAttribute {
  readonly entity: PermifyEntity;
  readonly attribute: string;
  /** `google.protobuf.Any` wrapping a Permify value message. */
  readonly value: { readonly typeUrl: string; readonly value: Buffer };
}

export interface PermifyCheckRequest {
  readonly tenantId: string;
  readonly metadata: PermifyReadMetadata;
  readonly entity: PermifyEntity;
  readonly permission: string;
  readonly subject: PermifySubject;
}

export interface PermifyLookupEntityRequest {
  readonly tenantId: string;
  readonly metadata: PermifyReadMetadata;
  readonly entityType: string;
  readonly permission: string;
  readonly subject: PermifySubject;
  readonly pageSize: number;
  readonly continuousToken: string;
}

export interface PermifyLookupSubjectRequest {
  readonly tenantId: string;
  readonly metadata: PermifyReadMetadata;
  readonly entity: PermifyEntity;
  readonly permission: string;
  readonly subjectReference: { readonly type: string; readonly relation: string };
  readonly pageSize: number;
  readonly continuousToken: string;
}

interface SnapTokenResponse {
  readonly snapToken: string;
}

interface PageResponse {
  readonly continuousToken: string;
}

type Call<Request, Response> = (
  request: Request,
  options?: PermifyCallOptions,
) => Promise<Response>;

export interface PermifyTransport {
  readonly permission: {
    /** `can` is Permify's CheckResult: 1 allowed, 2 denied, 0 unspecified. */
    readonly check: Call<PermifyCheckRequest, { readonly can: number }>;
    readonly lookupEntity: Call<
      PermifyLookupEntityRequest,
      PageResponse & { readonly entityIds: string[] }
    >;
    readonly lookupSubject: Call<
      PermifyLookupSubjectRequest,
      PageResponse & { readonly subjectIds: string[] }
    >;
  };
  readonly data: {
    readonly write: Call<
      {
        readonly tenantId: string;
        readonly metadata: PermifyWriteMetadata;
        readonly tuples: PermifyTuple[];
        readonly attributes: PermifyAttribute[];
      },
      SnapTokenResponse
    >;
    readonly writeRelationships: Call<
      {
        readonly tenantId: string;
        readonly metadata: PermifyWriteMetadata;
        readonly tuples: PermifyTuple[];
      },
      SnapTokenResponse
    >;
    readonly deleteRelationships: Call<
      { readonly tenantId: string; readonly filter: PermifyTupleFilter },
      SnapTokenResponse
    >;
  };
  readonly schema: {
    readonly write: Call<
      { readonly tenantId: string; readonly schema: string },
      { readonly schemaVersion: string }
    >;
    readonly list: Call<
      { readonly tenantId: string; readonly pageSize: number; readonly continuousToken: string },
      PageResponse & { readonly head: string }
    >;
  };
  readonly tenancy: {
    readonly create: Call<{ readonly id: string; readonly name: string }, object>;
    readonly list: Call<
      { readonly pageSize: number; readonly continuousToken: string },
      PageResponse & { readonly tenants: readonly { readonly id: string }[] }
    >;
  };
}
