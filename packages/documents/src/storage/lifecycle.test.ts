import { describe, expect, it } from 'vitest';

import {
  type RecordedRequest,
  S3_ERROR,
  type ScriptedResponse,
  scriptedHandler,
  TEST_STORAGE,
} from '../__fixtures__/s3.js';
import { createS3Client } from './config.js';
import {
  applyLifecycle,
  detectStorageProvider,
  fromS3Rule,
  LIFECYCLE_RULES,
  type LifecycleRuleSpec,
  lifecycleRulesFor,
  planLifecycle,
  toS3Rule,
} from './lifecycle.js';

const R2_RULES = lifecycleRulesFor('r2');

function ruleXml(spec: LifecycleRuleSpec): string {
  const action =
    spec.action.kind === 'expire'
      ? `<Expiration><Days>${spec.action.days}</Days></Expiration>`
      : `<AbortIncompleteMultipartUpload><DaysAfterInitiation>${spec.action.days}</DaysAfterInitiation></AbortIncompleteMultipartUpload>`;
  return `<Rule><ID>${spec.id}</ID><Filter><Prefix>${spec.prefix}</Prefix></Filter><Status>Enabled</Status>${action}</Rule>`;
}

function configurationXml(rules: readonly LifecycleRuleSpec[]): ScriptedResponse {
  return {
    statusCode: 200,
    body: `<?xml version="1.0" encoding="UTF-8"?><LifecycleConfiguration>${rules.map(ruleXml).join('')}</LifecycleConfiguration>`,
  };
}

const NO_CONFIGURATION: ScriptedResponse = {
  statusCode: 404,
  body: S3_ERROR('NoSuchLifecycleConfiguration'),
};

/** A bucket whose configuration is whatever was last PUT (bodies recorded). */
function bucket(initial: ScriptedResponse, afterPut: ScriptedResponse = initial) {
  let current = initial;
  const bodies: string[] = [];
  const { handler, requests } = scriptedHandler((request) => {
    if (request.method === 'PUT') {
      current = afterPut;
      return { statusCode: 200 };
    }
    return current;
  });
  const recording = {
    ...handler,
    handle(request: RecordedRequest & { readonly body?: string }) {
      if (typeof request.body === 'string') {
        bodies.push(request.body);
      }
      return handler.handle(request);
    },
  };
  return { client: createS3Client(TEST_STORAGE, { requestHandler: recording }), requests, bodies };
}

describe('lifecycle rules', () => {
  it('abort open multipart uploads and expire staged photos after a day, nothing else', () => {
    expect(LIFECYCLE_RULES).toEqual([
      {
        id: 'abort-incomplete-multipart-uploads',
        prefix: '',
        action: { kind: 'abort_multipart', days: 1 },
      },
      {
        id: 'expire-staged-expert-photos',
        prefix: 'experts/photos/new/',
        action: { kind: 'expire', days: 1 },
      },
    ]);
    const permanent = ['uploads/', 'documents/', 'experts/photos/'];
    for (const rule of LIFECYCLE_RULES.filter((entry) => entry.action.kind === 'expire')) {
      expect(permanent.some((prefix) => prefix.startsWith(rule.prefix))).toBe(false);
    }
  });

  it('leaves the multipart rule to MinIO’s own stale-upload expiry', () => {
    expect(R2_RULES).toHaveLength(2);
    expect(lifecycleRulesFor('s3')).toHaveLength(2);
    expect(lifecycleRulesFor('minio').map((rule) => rule.id)).toEqual([
      'expire-staged-expert-photos',
    ]);
  });

  it('detects the provider from the endpoint', () => {
    expect(detectStorageProvider('https://abc123.r2.cloudflarestorage.com')).toBe('r2');
    expect(detectStorageProvider('https://s3.eu-central-1.amazonaws.com')).toBe('s3');
    expect(detectStorageProvider('http://localhost:9000')).toBe('minio');
  });

  it('round-trips a spec through the S3 shape', () => {
    for (const spec of LIFECYCLE_RULES) {
      expect(fromS3Rule(toS3Rule(spec))).toEqual(spec);
    }
    expect(R2_RULES.map(toS3Rule)[1]).toEqual({
      ID: 'expire-staged-expert-photos',
      Status: 'Enabled',
      Filter: { Prefix: 'experts/photos/new/' },
      Expiration: { Days: 1 },
    });
  });

  it('does not read a rule it cannot express as one of its own', () => {
    const base = { ID: 'x', Status: 'Enabled' as const, Filter: { Prefix: 'a/' } };
    expect(fromS3Rule({ ...base, Expiration: { Days: 1 } })).not.toBeNull();
    expect(fromS3Rule({ ...base, Status: 'Disabled', Expiration: { Days: 1 } })).toBeNull();
    expect(
      fromS3Rule({ ...base, Filter: { Tag: { Key: 'k', Value: 'v' } }, Expiration: { Days: 1 } }),
    ).toBeNull();
    expect(fromS3Rule({ ...base, Expiration: { Date: new Date('2027-01-01') } })).toBeNull();
    expect(
      fromS3Rule({ ...base, Transitions: [{ Days: 30, StorageClass: 'GLACIER' }] }),
    ).toBeNull();
    expect(fromS3Rule({ ID: 'y', Status: 'Enabled', Expiration: { Days: 2 } })).toEqual({
      id: 'y',
      prefix: '',
      action: { kind: 'expire', days: 2 },
    });
  });
});

describe('planLifecycle', () => {
  it('adds every rule to an empty bucket and reports nothing for an identical one', () => {
    expect(planLifecycle([], R2_RULES)).toEqual({
      added: ['abort-incomplete-multipart-uploads', 'expire-staged-expert-photos'],
      changed: [],
      removed: [],
    });
    expect(planLifecycle(R2_RULES.map(toS3Rule), R2_RULES)).toEqual({
      added: [],
      changed: [],
      removed: [],
    });
  });

  it('replaces R2’s default abort rule and repairs a drifted one', () => {
    const current = [
      {
        ID: 'Default Multipart Abort Rule',
        Status: 'Enabled' as const,
        Filter: {},
        AbortIncompleteMultipartUpload: { DaysAfterInitiation: 7 },
      },
      toS3Rule({
        id: 'expire-staged-expert-photos',
        prefix: 'experts/photos/new/',
        action: { kind: 'expire', days: 30 },
      }),
    ];
    expect(planLifecycle(current, R2_RULES)).toEqual({
      added: ['abort-incomplete-multipart-uploads'],
      changed: ['expire-staged-expert-photos'],
      removed: ['Default Multipart Abort Rule'],
    });
  });
});

describe('applyLifecycle', () => {
  it('writes the whole configuration once and verifies it was kept', async () => {
    const { client, requests, bodies } = bucket(NO_CONFIGURATION, configurationXml(R2_RULES));

    const outcome = await applyLifecycle(client, 'pintell-documents', R2_RULES, { dryRun: false });

    expect(outcome.applied).toBe(true);
    expect(requests.map((request) => request.method)).toEqual(['GET', 'PUT', 'GET']);
    expect(Object.keys(requests[1]?.query ?? {})).toContain('lifecycle');
    // S3 requires an integrity header on this call; R2 and MinIO accept CRC32.
    expect(Object.keys(requests[1]?.headers ?? {}).some((name) => /checksum|md5/i.test(name))).toBe(
      true,
    );
    const body = bodies.join('');
    expect(body).toContain('<ID>expire-staged-expert-photos</ID>');
    expect(body).toContain('<Prefix>experts/photos/new/</Prefix>');
    expect(body).toContain('<DaysAfterInitiation>1</DaysAfterInitiation>');
    expect(body).not.toContain('uploads/');
  });

  it('is a no-op on a bucket that already matches, and a report in dry-run mode', async () => {
    const same = bucket(configurationXml(R2_RULES));
    expect(await applyLifecycle(same.client, 'b', R2_RULES, { dryRun: false })).toMatchObject({
      applied: false,
    });
    expect(same.requests.map((request) => request.method)).toEqual(['GET']);

    const drifted = bucket(NO_CONFIGURATION);
    const outcome = await applyLifecycle(drifted.client, 'b', R2_RULES, { dryRun: true });
    expect(outcome.applied).toBe(false);
    expect(outcome.plan.added).toHaveLength(2);
    expect(drifted.requests.map((request) => request.method)).toEqual(['GET']);
  });

  it('fails when the store drops part of what was written', async () => {
    const { client } = bucket(NO_CONFIGURATION, configurationXml(R2_RULES.slice(1)));
    await expect(applyLifecycle(client, 'b', R2_RULES, { dryRun: false })).rejects.toThrow(
      /did not keep/,
    );
  });

  it('surfaces a refused read and refuses an empty configuration', async () => {
    const denied = bucket({ statusCode: 403, body: S3_ERROR('AccessDenied') });
    await expect(applyLifecycle(denied.client, 'b', R2_RULES, { dryRun: true })).rejects.toThrow();
    await expect(applyLifecycle(denied.client, 'b', [], { dryRun: true })).rejects.toThrow(
      RangeError,
    );
  });
});
