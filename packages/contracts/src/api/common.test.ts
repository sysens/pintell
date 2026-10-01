import { describe, expect, it } from 'vitest';
import { z } from 'zod';

import {
  hasAnyField,
  httpUrlSchema,
  idSchema,
  isOrderedInstantRange,
  isOrderedRange,
  noticeIdSchema,
  queryBooleanSchema,
  queryListSchema,
  slugSchema,
} from './common.js';

describe('queryListSchema', () => {
  const list = queryListSchema(z.enum(['a', 'b']), 2);

  it('reads a single occurrence and a repeated key as a list', () => {
    expect(list.parse('a')).toEqual(['a']);
    expect(list.parse(['a', 'b'])).toEqual(['a', 'b']);
  });

  it('validates every item and the list length', () => {
    expect(list.safeParse('c').success).toBe(false);
    expect(list.safeParse(['a', 'c']).success).toBe(false);
    expect(list.safeParse(['a', 'b', 'a']).success).toBe(false);
  });
});

describe('queryBooleanSchema', () => {
  it('accepts only the canonical wire strings and JSON booleans', () => {
    expect(queryBooleanSchema.parse('true')).toBe(true);
    expect(queryBooleanSchema.parse('false')).toBe(false);
    expect(queryBooleanSchema.parse(false)).toBe(false);
    expect(queryBooleanSchema.safeParse('1').success).toBe(false);
    expect(queryBooleanSchema.safeParse('yes').success).toBe(false);
  });
});

describe('identifier schemas', () => {
  it('accepts upstream notice ids and rejects path tricks', () => {
    expect(noticeIdSchema.safeParse('OP00312345').success).toBe(true);
    expect(noticeIdSchema.safeParse('EBRD-12345').success).toBe(true);
    expect(noticeIdSchema.safeParse('../etc').success).toBe(false);
    expect(noticeIdSchema.safeParse('a/b').success).toBe(false);
    expect(noticeIdSchema.safeParse('').success).toBe(false);
  });

  it('accepts UUIDs and Clerk ids as opaque ids', () => {
    expect(idSchema.safeParse('3f1c2a4e-7d1b-4c3a-9e2f-0a1b2c3d4e5f').success).toBe(true);
    expect(idSchema.safeParse('org_2abcDEF').success).toBe(true);
    expect(idSchema.safeParse('a b').success).toBe(false);
  });

  it('accepts lowercase unicode slugs only', () => {
    expect(slugSchema.safeParse('mohini-kak').success).toBe(true);
    expect(slugSchema.safeParse('ооо-строй-2020').success).toBe(true);
    expect(slugSchema.safeParse('Upper-Case').success).toBe(false);
    expect(slugSchema.safeParse('double--dash').success).toBe(false);
  });
});

describe('httpUrlSchema', () => {
  it('keeps script and data URLs away from hrefs', () => {
    expect(httpUrlSchema.safeParse('https://projects.worldbank.org/x').success).toBe(true);
    expect(httpUrlSchema.safeParse('javascript:alert(1)').success).toBe(false);
    expect(httpUrlSchema.safeParse('data:text/html,<b>x</b>').success).toBe(false);
    expect(httpUrlSchema.safeParse('ftp://example.org/file').success).toBe(false);
  });
});

describe('range and patch helpers', () => {
  it('orders dates lexicographically and instants chronologically', () => {
    expect(isOrderedRange('2026-01-01', '2026-02-01')).toBe(true);
    expect(isOrderedRange('2026-03-01', '2026-02-01')).toBe(false);
    expect(isOrderedRange(undefined, '2026-02-01')).toBe(true);
    expect(isOrderedInstantRange('2026-01-01T10:00:00+05:00', '2026-01-01T06:00:00Z')).toBe(true);
    expect(isOrderedInstantRange('2026-01-01T12:00:00+05:00', '2026-01-01T06:00:00Z')).toBe(false);
  });

  it('detects an empty update', () => {
    expect(hasAnyField({ name: undefined })).toBe(false);
    expect(hasAnyField({ name: undefined, note: null })).toBe(true);
  });
});
