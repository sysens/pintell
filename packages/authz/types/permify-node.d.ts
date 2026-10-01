// Declarations for the part of @permify/permify-node 1.7 this package uses,
// copied from the package's own `.d.ts` files.
//
// Why vendored: the package publishes its generated protobuf sources (`*.ts`)
// beside the declarations. TypeScript resolves an extensionless import to the
// `.ts` source before the `.d.ts`, then type-checks that source as CommonJS,
// which is an error under this repository's `verbatimModuleSyntax`. tsconfig
// `paths` sends the compiler here; at runtime Node loads the real package.
// Nothing in the public API of @pintell/authz refers to these types, so
// consumers never resolve the package's broken sources either.

type Builtin = Date | Function | Uint8Array | string | number | boolean | undefined;

type DeepPartial<T> = T extends Builtin
  ? T
  : T extends Array<infer U>
    ? Array<DeepPartial<U>>
    : T extends ReadonlyArray<infer U>
      ? ReadonlyArray<DeepPartial<U>>
      : T extends {}
        ? { [K in keyof T]?: DeepPartial<T[K]> }
        : Partial<T>;

declare const middlewareBrand: unique symbol;

export declare namespace grpc {
  /** nice-grpc client middleware; opaque here. */
  interface ClientMiddleware {
    readonly [middlewareBrand]: true;
  }

  interface Config {
    endpoint: string;
    cert: Buffer | null;
    pk: Buffer | null;
    certChain: Buffer | null;
    insecure: boolean | null;
  }

  /** The nice-grpc `CallOptions` members this package passes. */
  interface CallOptions {
    signal?: AbortSignal;
  }

  type UnaryMethod<Request, Response> = (
    request: DeepPartial<Request>,
    options?: CallOptions,
  ) => Promise<Response>;

  interface PermifyClient {
    permission: {
      check: UnaryMethod<payload.PermissionCheckRequest, payload.PermissionCheckResponse>;
      lookupEntity: UnaryMethod<
        payload.PermissionLookupEntityRequest,
        payload.PermissionLookupEntityResponse
      >;
      lookupSubject: UnaryMethod<
        payload.PermissionLookupSubjectRequest,
        payload.PermissionLookupSubjectResponse
      >;
    };
    data: {
      write: UnaryMethod<payload.DataWriteRequest, payload.DataWriteResponse>;
      writeRelationships: UnaryMethod<
        payload.RelationshipWriteRequest,
        payload.RelationshipWriteResponse
      >;
      deleteRelationships: UnaryMethod<
        payload.RelationshipDeleteRequest,
        payload.RelationshipDeleteResponse
      >;
    };
    schema: {
      write: UnaryMethod<payload.SchemaWriteRequest, payload.SchemaWriteResponse>;
      list: UnaryMethod<payload.SchemaListRequest, payload.SchemaListResponse>;
    };
    tenancy: {
      create: UnaryMethod<payload.TenantCreateRequest, payload.TenantCreateResponse>;
      list: UnaryMethod<payload.TenantListRequest, payload.TenantListResponse>;
    };
  }

  function newClient(conf: Config, ...interceptors: ClientMiddleware[]): PermifyClient;

  const newAccessTokenInterceptor: (token: string) => ClientMiddleware;

  namespace base {
    enum CheckResult {
      CHECK_RESULT_UNSPECIFIED = 0,
      CHECK_RESULT_ALLOWED = 1,
      CHECK_RESULT_DENIED = 2,
      UNRECOGNIZED = -1,
    }

    interface Entity {
      type: string;
      id: string;
    }
    interface Subject {
      type: string;
      id: string;
      relation: string;
    }
    interface RelationReference {
      type: string;
      relation: string;
    }
    interface Tuple {
      entity: Entity | undefined;
      relation: string;
      subject: Subject | undefined;
    }
    interface EntityFilter {
      type: string;
      ids: string[];
    }
    interface SubjectFilter {
      type: string;
      ids: string[];
      relation: string;
    }
    interface TupleFilter {
      entity: EntityFilter | undefined;
      relation: string;
      subject: SubjectFilter | undefined;
    }
    /** google.protobuf.Any */
    interface Any {
      typeUrl: string;
      value: Buffer;
    }
    interface Attribute {
      entity: Entity | undefined;
      attribute: string;
      value: Any | undefined;
    }
    interface BooleanValue {
      data: boolean;
    }
    interface Tenant {
      id: string;
      name: string;
      createdAt: Date | undefined;
    }
    interface BinaryWriter {
      finish(): Uint8Array;
    }
    const BooleanValue: {
      encode(message: BooleanValue): BinaryWriter;
    };
  }

  namespace payload {
    interface ReadMetadata {
      schemaVersion: string;
      snapToken: string;
      depth: number;
    }
    interface PermissionCheckRequest {
      tenantId: string;
      metadata: ReadMetadata | undefined;
      entity: base.Entity | undefined;
      permission: string;
      subject: base.Subject | undefined;
    }
    interface PermissionCheckResponse {
      can: base.CheckResult;
      metadata: { checkCount: number } | undefined;
    }
    interface PermissionLookupEntityRequest {
      tenantId: string;
      metadata: ReadMetadata | undefined;
      entityType: string;
      permission: string;
      subject: base.Subject | undefined;
      pageSize: number;
      continuousToken: string;
    }
    interface PermissionLookupEntityResponse {
      entityIds: string[];
      continuousToken: string;
    }
    interface PermissionLookupSubjectRequest {
      tenantId: string;
      metadata: ReadMetadata | undefined;
      entity: base.Entity | undefined;
      permission: string;
      subjectReference: base.RelationReference | undefined;
      pageSize: number;
      continuousToken: string;
    }
    interface PermissionLookupSubjectResponse {
      subjectIds: string[];
      continuousToken: string;
    }
    interface DataWriteRequest {
      tenantId: string;
      metadata: { schemaVersion: string } | undefined;
      tuples: base.Tuple[];
      attributes: base.Attribute[];
    }
    interface DataWriteResponse {
      snapToken: string;
    }
    interface RelationshipWriteRequest {
      tenantId: string;
      metadata: { schemaVersion: string } | undefined;
      tuples: base.Tuple[];
    }
    interface RelationshipWriteResponse {
      snapToken: string;
    }
    interface RelationshipDeleteRequest {
      tenantId: string;
      filter: base.TupleFilter | undefined;
    }
    interface RelationshipDeleteResponse {
      snapToken: string;
    }
    interface SchemaWriteRequest {
      tenantId: string;
      schema: string;
    }
    interface SchemaWriteResponse {
      schemaVersion: string;
    }
    interface SchemaListRequest {
      tenantId: string;
      pageSize: number;
      continuousToken: string;
    }
    interface SchemaListResponse {
      head: string;
      schemas: { version: string; createdAt: string }[];
      continuousToken: string;
    }
    interface TenantCreateRequest {
      id: string;
      name: string;
    }
    interface TenantCreateResponse {
      tenant: base.Tenant | undefined;
    }
    interface TenantListRequest {
      pageSize: number;
      continuousToken: string;
    }
    interface TenantListResponse {
      tenants: base.Tenant[];
      continuousToken: string;
    }
  }
}
