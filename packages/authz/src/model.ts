/**
 * The authorization model of `schema.perm`, as data. Every entity, relation
 * (with its allowed subjects), attribute and permission appears here exactly
 * as in the schema; `model.test.ts` parses the schema file and fails on drift.
 *
 * Relation targets use Permify notation: `user` is a user subject,
 * `console_role#member` is the member set of a console role.
 */
export const AUTHZ_MODEL = {
  user: {
    relations: {},
    attributes: {},
    permissions: [],
  },
  platform: {
    relations: { super_admin: ['user'] },
    attributes: {},
    permissions: ['administer'],
  },
  console_role: {
    relations: { member: ['user'] },
    attributes: {},
    permissions: [],
  },
  console_module: {
    relations: { platform: ['platform'], granted: ['console_role#member'] },
    attributes: {},
    permissions: ['open'],
  },
  organization: {
    relations: { admin: ['user'], member: ['user'] },
    attributes: { confirmed: 'boolean' },
    permissions: ['view', 'manage', 'use_product'],
  },
  document: {
    relations: { owner: ['organization'], platform: ['platform'] },
    attributes: {},
    permissions: ['view'],
  },
  vendor_profile: {
    relations: { owner: ['organization'] },
    attributes: {},
    permissions: ['view', 'edit'],
  },
  conversation: {
    relations: { owner: ['user'] },
    attributes: {},
    permissions: ['view', 'manage'],
  },
  saved_search: {
    relations: { owner: ['user'], organization: ['organization'] },
    attributes: {},
    permissions: ['view', 'manage'],
  },
} as const;

type Model = typeof AUTHZ_MODEL;

export type EntityType = keyof Model;

// Distributive, so the union of all entities yields every relation name rather
// than only the names every entity shares.
export type RelationName<Entity extends EntityType> = Entity extends EntityType
  ? keyof Model[Entity]['relations'] & string
  : never;

export type PermissionName<Entity extends EntityType> = Model[Entity]['permissions'][number];

export type AttributeName<Entity extends EntityType> = Entity extends EntityType
  ? keyof Model[Entity]['attributes'] & string
  : never;

/** Permify checks accept a permission or a relation name. */
export type Checkable<Entity extends EntityType> = PermissionName<Entity> | RelationName<Entity>;

/** The single platform entity id (`platform:pintell`). */
export const PLATFORM_ID = 'pintell';

export interface EntityRef<Entity extends EntityType = EntityType> {
  readonly type: Entity;
  readonly id: string;
}

/** A subject: an entity, or a relation's member set when `relation` is given. */
export type SubjectRef = {
  [Entity in EntityType]: {
    readonly type: Entity;
    readonly id: string;
    readonly relation?: RelationName<Entity>;
  };
}[EntityType];

type RelationTarget<
  Entity extends EntityType,
  Relation extends RelationName<Entity>,
> = Model[Entity]['relations'][Relation] extends readonly (infer Target)[] ? Target : never;

/** Turns `console_role#member` into `{ type: 'console_role', id, relation: 'member' }`. */
type SubjectForTarget<Target> = Target extends `${infer Type}#${infer Relation}`
  ? { readonly type: Type; readonly id: string; readonly relation: Relation }
  : Target extends EntityType
    ? { readonly type: Target; readonly id: string; readonly relation?: undefined }
    : never;

/** A relationship tuple the schema allows, e.g. `organization:o1#admin@user:u1`. */
export type RelationshipTuple = {
  [Entity in EntityType]: {
    [Relation in RelationName<Entity>]: {
      readonly entity: EntityRef<Entity>;
      readonly relation: Relation;
      readonly subject: SubjectForTarget<RelationTarget<Entity, Relation>>;
    };
  }[RelationName<Entity>];
}[EntityType];

type AttributeValue<Kind> = Kind extends 'boolean' ? boolean : never;

/** An attribute value the schema declares, e.g. `organization:o1$confirmed = true`. */
export type AttributeWrite = {
  [Entity in EntityType]: {
    [Attribute in AttributeName<Entity>]: {
      readonly entity: EntityRef<Entity>;
      readonly attribute: Attribute;
      readonly value: AttributeValue<Model[Entity]['attributes'][Attribute]>;
    };
  }[AttributeName<Entity>];
}[EntityType];
