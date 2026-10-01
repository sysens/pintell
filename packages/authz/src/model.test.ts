import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

import { AUTHZ_MODEL } from './model.js';

interface ParsedEntity {
  relations: Record<string, string[]>;
  attributes: Record<string, string>;
  permissions: Record<string, string>;
}

/** A line-oriented reader for the subset of the Permify DSL that schema.perm uses. */
function parseSchema(source: string): Record<string, ParsedEntity> {
  const entities: Record<string, ParsedEntity> = {};
  let current: ParsedEntity | undefined;
  for (const raw of source.split('\n')) {
    const line = raw.replace(/\/\/.*$/, '').trim();
    if (line === '') {
      continue;
    }
    const opening = /^entity (\w+) \{(\s*\})?$/.exec(line);
    if (opening?.[1] !== undefined) {
      const entity: ParsedEntity = { relations: {}, attributes: {}, permissions: {} };
      entities[opening[1]] = entity;
      current = opening[2] === undefined ? entity : undefined;
      continue;
    }
    if (line === '}') {
      current = undefined;
      continue;
    }
    if (current === undefined) {
      throw new Error(`Unexpected line outside an entity: ${line}`);
    }
    const relation = /^relation (\w+) (.+)$/.exec(line);
    const attribute = /^attribute (\w+) (\w+)$/.exec(line);
    const permission = /^permission (\w+) = (.+)$/.exec(line);
    if (relation?.[1] !== undefined && relation[2] !== undefined) {
      current.relations[relation[1]] = relation[2]
        .split(/\s+/)
        .map((target) => target.replace(/^@/, ''));
    } else if (attribute?.[1] !== undefined && attribute[2] !== undefined) {
      current.attributes[attribute[1]] = attribute[2];
    } else if (permission?.[1] !== undefined && permission[2] !== undefined) {
      current.permissions[permission[1]] = permission[2];
    } else {
      throw new Error(`Unrecognised schema line: ${line}`);
    }
  }
  return entities;
}

const schema = parseSchema(readFileSync(new URL('../schema.perm', import.meta.url), 'utf8'));

describe('schema.perm and AUTHZ_MODEL', () => {
  it('declare the same entities', () => {
    expect(Object.keys(schema).sort()).toEqual(Object.keys(AUTHZ_MODEL).sort());
  });

  it.each(Object.entries(AUTHZ_MODEL))(
    '%s has the same relations, attributes and permissions',
    (name, entity) => {
      const parsed = schema[name];
      expect(parsed).toBeDefined();
      expect(parsed?.relations).toEqual(entity.relations);
      expect(parsed?.attributes).toEqual(entity.attributes);
      expect(Object.keys(parsed?.permissions ?? {})).toEqual([...entity.permissions]);
    },
  );

  it('only references names that exist in permission expressions', () => {
    for (const [name, entity] of Object.entries(schema)) {
      const local = new Set([
        ...Object.keys(entity.relations),
        ...Object.keys(entity.attributes),
        ...Object.keys(entity.permissions),
      ]);
      for (const expression of Object.values(entity.permissions)) {
        const references = expression.match(/[a-z_]+(\.[a-z_]+)?/g) ?? [];
        for (const reference of references.filter((word) => !['and', 'or', 'not'].includes(word))) {
          const [head = '', tail] = reference.split('.');
          expect(local.has(head), `${name}: ${reference}`).toBe(true);
          if (tail !== undefined) {
            for (const target of entity.relations[head] ?? []) {
              const targetEntity = schema[target.split('#')[0] ?? ''];
              const targetNames = [
                ...Object.keys(targetEntity?.permissions ?? {}),
                ...Object.keys(targetEntity?.relations ?? {}),
              ];
              expect(targetNames, `${name}: ${reference}`).toContain(tail);
            }
          }
        }
      }
    }
  });

  it('points every relation at declared entities and relations', () => {
    for (const entity of Object.values(schema)) {
      for (const targets of Object.values(entity.relations)) {
        for (const target of targets) {
          const [type = '', relation] = target.split('#');
          expect(schema[type]).toBeDefined();
          if (relation !== undefined) {
            expect(Object.keys(schema[type]?.relations ?? {})).toContain(relation);
          }
        }
      }
    }
  });
});
