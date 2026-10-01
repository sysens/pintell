import { grpc } from '@permify/permify-node';

import type {
  AttributeWrite,
  Checkable,
  EntityRef,
  EntityType,
  RelationName,
  RelationshipTuple,
  SubjectRef,
} from './model.js';
import type {
  PermifyAttribute,
  PermifyCheckRequest,
  PermifyLookupEntityRequest,
  PermifyLookupSubjectRequest,
  PermifyReadMetadata,
  PermifySubject,
  PermifyTuple,
  PermifyTupleFilter,
} from './transport.js';

/** Permify's limit on lookup pages and on tuples per write. */
export const MAX_PAGE_SIZE = 100;
export const MAX_TUPLES_PER_WRITE = 100;

const BOOLEAN_VALUE_TYPE_URL = 'type.googleapis.com/base.v1.BooleanValue';

/** Consistency and traversal settings shared by read requests. */
export interface ReadMetadata {
  /** Traversal depth; Permify requires at least 3. */
  readonly depth: number;
  /** A write's snap token, for read-your-writes; empty reads the latest snapshot. */
  readonly snapToken?: string | undefined;
}

export interface CheckInput<Entity extends EntityType> {
  readonly entity: EntityRef<Entity>;
  readonly permission: Checkable<Entity>;
  readonly subject: SubjectRef;
  readonly snapToken?: string;
}

export interface LookupEntitiesInput<Entity extends EntityType> {
  readonly entityType: Entity;
  readonly permission: Checkable<Entity>;
  readonly subject: SubjectRef;
  readonly pageSize?: number;
  readonly continuousToken?: string;
  readonly snapToken?: string;
}

export interface LookupSubjectsInput<Entity extends EntityType> {
  readonly entity: EntityRef<Entity>;
  readonly permission: Checkable<Entity>;
  readonly subjectType: EntityType;
  /** Look up member sets (`console_role#member`) instead of plain subjects. */
  readonly subjectRelation?: string;
  readonly pageSize?: number;
  readonly continuousToken?: string;
  readonly snapToken?: string;
}

export interface RelationshipFilter<Entity extends EntityType> {
  readonly entity: { readonly type: Entity; readonly ids?: readonly string[] };
  readonly relation?: RelationName<Entity>;
  readonly subject?: {
    readonly type: EntityType;
    readonly ids?: readonly string[];
    readonly relation?: string;
  };
}

function metadata(read: ReadMetadata): PermifyReadMetadata {
  return { schemaVersion: '', snapToken: read.snapToken ?? '', depth: read.depth };
}

function pageSize(requested: number | undefined): number {
  const size = requested ?? MAX_PAGE_SIZE;
  if (!Number.isInteger(size) || size < 1 || size > MAX_PAGE_SIZE) {
    throw new RangeError(`Lookup page size must be an integer from 1 to ${MAX_PAGE_SIZE}.`);
  }
  return size;
}

function subject(ref: SubjectRef): PermifySubject {
  return { type: ref.type, id: ref.id, relation: ref.relation ?? '' };
}

export function toCheckRequest<Entity extends EntityType>(
  tenantId: string,
  input: CheckInput<Entity>,
  depth: number,
): PermifyCheckRequest {
  return {
    tenantId,
    metadata: metadata({ depth, snapToken: input.snapToken }),
    entity: { type: input.entity.type, id: input.entity.id },
    permission: input.permission,
    subject: subject(input.subject),
  };
}

export function toLookupEntityRequest<Entity extends EntityType>(
  tenantId: string,
  input: LookupEntitiesInput<Entity>,
  depth: number,
): PermifyLookupEntityRequest {
  return {
    tenantId,
    metadata: metadata({ depth, snapToken: input.snapToken }),
    entityType: input.entityType,
    permission: input.permission,
    subject: subject(input.subject),
    pageSize: pageSize(input.pageSize),
    continuousToken: input.continuousToken ?? '',
  };
}

export function toLookupSubjectRequest<Entity extends EntityType>(
  tenantId: string,
  input: LookupSubjectsInput<Entity>,
  depth: number,
): PermifyLookupSubjectRequest {
  return {
    tenantId,
    metadata: metadata({ depth, snapToken: input.snapToken }),
    entity: { type: input.entity.type, id: input.entity.id },
    permission: input.permission,
    subjectReference: { type: input.subjectType, relation: input.subjectRelation ?? '' },
    pageSize: pageSize(input.pageSize),
    continuousToken: input.continuousToken ?? '',
  };
}

export function toTuple(tuple: RelationshipTuple): PermifyTuple {
  return {
    entity: { type: tuple.entity.type, id: tuple.entity.id },
    relation: tuple.relation,
    subject: {
      type: tuple.subject.type,
      id: tuple.subject.id,
      relation: tuple.subject.relation ?? '',
    },
  };
}

/** Rejects writes Permify would reject, before any of them is sent. */
export function toTuples(tuples: readonly RelationshipTuple[]): PermifyTuple[] {
  if (tuples.length === 0 || tuples.length > MAX_TUPLES_PER_WRITE) {
    throw new RangeError(`A relationship write carries 1 to ${MAX_TUPLES_PER_WRITE} tuples.`);
  }
  return tuples.map(toTuple);
}

export function toTupleFilter<Entity extends EntityType>(
  filter: RelationshipFilter<Entity>,
): PermifyTupleFilter {
  return {
    entity: { type: filter.entity.type, ids: [...(filter.entity.ids ?? [])] },
    relation: filter.relation ?? '',
    subject:
      filter.subject === undefined
        ? undefined
        : {
            type: filter.subject.type,
            ids: [...(filter.subject.ids ?? [])],
            relation: filter.subject.relation ?? '',
          },
  };
}

/** Attribute values travel as `google.protobuf.Any` wrapping Permify's value messages. */
export function toAttribute(write: AttributeWrite): PermifyAttribute {
  const encoded = grpc.base.BooleanValue.encode({ data: write.value }).finish();
  return {
    entity: { type: write.entity.type, id: write.entity.id },
    attribute: write.attribute,
    value: { typeUrl: BOOLEAN_VALUE_TYPE_URL, value: Buffer.from(encoded) },
  };
}

/** Permify's `CheckResult.CHECK_RESULT_ALLOWED`. */
const CHECK_RESULT_ALLOWED = 1;

/** True only for an explicit ALLOWED; UNSPECIFIED, DENIED and unrecognised results deny. */
export function isAllowed(result: number): boolean {
  return result === CHECK_RESULT_ALLOWED;
}
