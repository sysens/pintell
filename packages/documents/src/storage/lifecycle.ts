import {
  GetBucketLifecycleConfigurationCommand,
  type LifecycleRule,
  PutBucketLifecycleConfigurationCommand,
  S3ServiceException,
  type S3Client,
} from '@aws-sdk/client-s3';

import { STAGED_EXPERT_PHOTO_PREFIX } from './keys.js';

/** Where the bucket lives; decides which rules the store can hold. */
export type StorageProvider = 'r2' | 's3' | 'minio';

export type LifecycleAction =
  | { readonly kind: 'expire'; readonly days: number }
  | { readonly kind: 'abort_multipart'; readonly days: number };

export interface LifecycleRuleSpec {
  readonly id: string;
  /** `''` is the whole bucket. */
  readonly prefix: string;
  readonly action: LifecycleAction;
}

/**
 * The documents bucket's lifecycle; this list is the whole configuration, so
 * a rule added by hand in the dashboard is removed by the next apply.
 *
 * - Multipart uploads left open are invisible, billed storage. Nothing in the
 *   stack uploads in parts except the SDK for large objects, and an upload
 *   that has not completed in a day never will.
 * - Staged expert photos are copied to the expert's own folder on save; one
 *   still staged after a day belongs to a form that was abandoned.
 *
 * There is deliberately no rule for `uploads/`: it is the permanent home of
 * vendor uploads, not a staging prefix. `documents/` is content-addressed and
 * permanent too.
 */
export const LIFECYCLE_RULES: readonly LifecycleRuleSpec[] = [
  {
    id: 'abort-incomplete-multipart-uploads',
    prefix: '',
    action: { kind: 'abort_multipart', days: 1 },
  },
  {
    id: 'expire-staged-expert-photos',
    prefix: STAGED_EXPERT_PHOTO_PREFIX,
    action: { kind: 'expire', days: 1 },
  },
];

/**
 * The rules a provider's store can hold. MinIO has no multipart-abort
 * lifecycle action (it rejects the rule) and instead expires stale multipart
 * uploads by itself after 24 hours (`api stale_uploads_expiry`).
 */
export function lifecycleRulesFor(provider: StorageProvider): LifecycleRuleSpec[] {
  return LIFECYCLE_RULES.filter(
    (rule) => provider !== 'minio' || rule.action.kind !== 'abort_multipart',
  );
}

/** R2 and AWS are recognised by endpoint; any other endpoint is the local MinIO. */
export function detectStorageProvider(endpoint: string): StorageProvider {
  const host = new URL(endpoint).hostname;
  if (host.endsWith('.r2.cloudflarestorage.com')) {
    return 'r2';
  }
  return host === 'amazonaws.com' || host.endsWith('.amazonaws.com') ? 's3' : 'minio';
}

export function toS3Rule(spec: LifecycleRuleSpec): LifecycleRule {
  return {
    ID: spec.id,
    Status: 'Enabled',
    Filter: { Prefix: spec.prefix },
    ...(spec.action.kind === 'expire'
      ? { Expiration: { Days: spec.action.days } }
      : { AbortIncompleteMultipartUpload: { DaysAfterInitiation: spec.action.days } }),
  };
}

/** A stored rule in spec form, or null when it holds anything the specs cannot express. */
export function fromS3Rule(rule: LifecycleRule): LifecycleRuleSpec | null {
  const filter = rule.Filter ?? {};
  const narrowed =
    filter.Tag !== undefined ||
    filter.And !== undefined ||
    filter.ObjectSizeGreaterThan !== undefined ||
    filter.ObjectSizeLessThan !== undefined;
  const extra =
    (rule.Transitions?.length ?? 0) > 0 ||
    (rule.NoncurrentVersionTransitions?.length ?? 0) > 0 ||
    rule.NoncurrentVersionExpiration !== undefined;
  if (rule.ID === undefined || rule.Status !== 'Enabled' || narrowed || extra) {
    return null;
  }
  // The top-level `Prefix` of old configurations is not read: such a rule shows as
  // changed and is rewritten in the `Filter` form.
  const prefix = filter.Prefix ?? '';
  const expire = rule.Expiration;
  const abort = rule.AbortIncompleteMultipartUpload?.DaysAfterInitiation;
  if (expire !== undefined && abort === undefined) {
    const plain = expire.Date === undefined && expire.ExpiredObjectDeleteMarker !== true;
    return plain && expire.Days !== undefined
      ? { id: rule.ID, prefix, action: { kind: 'expire', days: expire.Days } }
      : null;
  }
  return expire === undefined && abort !== undefined
    ? { id: rule.ID, prefix, action: { kind: 'abort_multipart', days: abort } }
    : null;
}

export interface LifecyclePlan {
  /** Rule ids the bucket lacks. */
  readonly added: readonly string[];
  /** Rule ids the bucket holds in another form. */
  readonly changed: readonly string[];
  /** Rules the bucket holds that the code does not (unnamed ones as `(no id)`). */
  readonly removed: readonly string[];
}

export function isUnchanged(plan: LifecyclePlan): boolean {
  return plan.added.length + plan.changed.length + plan.removed.length === 0;
}

function sameRule(left: LifecycleRuleSpec, right: LifecycleRuleSpec): boolean {
  return (
    left.id === right.id &&
    left.prefix === right.prefix &&
    left.action.kind === right.action.kind &&
    left.action.days === right.action.days
  );
}

/** What applying `desired` would change in a bucket currently holding `current`. */
export function planLifecycle(
  current: readonly LifecycleRule[],
  desired: readonly LifecycleRuleSpec[],
): LifecyclePlan {
  const stored = new Map<string, LifecycleRuleSpec | null>();
  const duplicated = new Set<string>();
  for (const rule of current) {
    const id = rule.ID ?? '(no id)';
    if (stored.has(id)) {
      duplicated.add(id);
    }
    stored.set(id, fromS3Rule(rule));
  }
  const wanted = new Set(desired.map((rule) => rule.id));
  const added: string[] = [];
  const changed: string[] = [];
  for (const rule of desired) {
    const existing = stored.get(rule.id);
    if (existing === undefined) {
      added.push(rule.id);
    } else if (existing === null || duplicated.has(rule.id) || !sameRule(existing, rule)) {
      changed.push(rule.id);
    }
  }
  const removed = [...stored.keys()].filter((id) => !wanted.has(id));
  return { added, changed, removed };
}

/** The bucket's rules; a bucket without a configuration has none. */
export async function readLifecycleRules(
  client: S3Client,
  bucket: string,
): Promise<LifecycleRule[]> {
  try {
    const output = await client.send(
      new GetBucketLifecycleConfigurationCommand({ Bucket: bucket }),
    );
    return output.Rules ?? [];
  } catch (error) {
    if (error instanceof S3ServiceException && error.name === 'NoSuchLifecycleConfiguration') {
      return [];
    }
    throw error;
  }
}

export interface LifecycleOutcome {
  readonly plan: LifecyclePlan;
  /** False when nothing differed, or when `dryRun` only reported the plan. */
  readonly applied: boolean;
}

/**
 * Makes the bucket's lifecycle equal to `rules`, idempotently: an unchanged
 * bucket is not written. The configuration is read back after a write, so a
 * store that silently drops part of it fails here instead of in a month.
 */
export async function applyLifecycle(
  client: S3Client,
  bucket: string,
  rules: readonly LifecycleRuleSpec[],
  options: { readonly dryRun: boolean },
): Promise<LifecycleOutcome> {
  if (rules.length === 0) {
    throw new RangeError('a lifecycle configuration needs at least one rule');
  }
  const plan = planLifecycle(await readLifecycleRules(client, bucket), rules);
  if (isUnchanged(plan) || options.dryRun) {
    return { plan, applied: false };
  }
  await client.send(
    new PutBucketLifecycleConfigurationCommand({
      Bucket: bucket,
      LifecycleConfiguration: { Rules: rules.map(toS3Rule) },
    }),
  );
  const kept = planLifecycle(await readLifecycleRules(client, bucket), rules);
  if (!isUnchanged(kept)) {
    throw new Error(`the store did not keep the lifecycle as written: ${JSON.stringify(kept)}`);
  }
  return { plan, applied: true };
}
