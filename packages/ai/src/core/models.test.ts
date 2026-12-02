import { describe, expect, it } from 'vitest';

import { claudeModelIdSchema, normaliseModelId } from './models.js';

describe('normaliseModelId', () => {
  it('reads a dot between digits as the hyphen Anthropic ids use', () => {
    expect(normaliseModelId('claude-sonnet-5.5')).toBe('claude-sonnet-5-5');
    expect(normaliseModelId(' Claude-Opus-5.5 ')).toBe('claude-opus-5-5');
    expect(normaliseModelId('claude-opus-4.8')).toBe('claude-opus-4-8');
    expect(normaliseModelId('claude-x-1.2.3')).toBe('claude-x-1-2-3');
    expect(normaliseModelId('claude-sonnet-5-5')).toBe('claude-sonnet-5-5');
  });
});

describe('claudeModelIdSchema', () => {
  it('takes an Anthropic id, dotted or not, and refuses anything else', () => {
    expect(claudeModelIdSchema.parse('claude-sonnet-5.5')).toBe('claude-sonnet-5-5');
    expect(claudeModelIdSchema.parse('claude-haiku-4-5-20251001')).toBe(
      'claude-haiku-4-5-20251001',
    );
    for (const wrong of [
      'gpt-5',
      'sonnet-5-5',
      'anthropic.claude-opus-5-5',
      'claude-opus-4-5@20251101',
      'claude-',
      'claude-opus 5',
    ]) {
      expect(claudeModelIdSchema.safeParse(wrong).success, wrong).toBe(false);
    }
  });
});
