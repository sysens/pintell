import { describe, expect, it } from 'vitest';
import { z } from 'zod';

import { parseGoldCase, runM3Evaluation } from './eval-m3.js';

const reportSchema = z.object({
  cases: z.number(),
  metrics: z.object({ agreement: z.number(), gateFalsePass: z.number() }),
});

describe('eval:m3', () => {
  it('reproduces the decision card of the M3 worked example from the stored gold set', async () => {
    let output = '';
    await runM3Evaluation(['--json'], (text) => {
      output += text;
    });
    const report = reportSchema.parse(JSON.parse(output));
    expect(report.cases).toBeGreaterThanOrEqual(1);
    expect(report.metrics).toEqual({ agreement: 1, gateFalsePass: 0 });
  });

  it('prints each metric beside its target', async () => {
    let output = '';
    await runM3Evaluation([], (text) => {
      output += text;
    });
    expect(output).toContain('gate/minimum false pass');
    expect(output).toContain('met');
  });

  it('names the file a malformed case came from', () => {
    expect(() => parseGoldCase('broken.json', '{"id":"x"}')).toThrow(/broken\.json/);
  });
});
