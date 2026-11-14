import { z } from 'zod';

/** UI and content locales. Uzbek is the product default. */
export const LOCALES = ['uz', 'en', 'ru'] as const;
export const localeSchema = z.enum(LOCALES);
export type Locale = z.infer<typeof localeSchema>;
export const DEFAULT_LOCALE: Locale = 'uz';

/**
 * A vendor organization (a Clerk organization). Product access requires
 * `confirmed`; `rejected` is retained, never deleted.
 */
export const ORGANIZATION_STATUSES = ['pending', 'confirmed', 'rejected'] as const;
export const organizationStatusSchema = z.enum(ORGANIZATION_STATUSES);
export type OrganizationStatus = z.infer<typeof organizationStatusSchema>;

/** Consulting firm, contractor/supplier, or an individual consultant working alone. */
export const ORGANIZATION_KINDS = ['firm', 'contractor', 'individual'] as const;
export const organizationKindSchema = z.enum(ORGANIZATION_KINDS);
export type OrganizationKind = z.infer<typeof organizationKindSchema>;

export const PLANS = ['trial', 'standard', 'enterprise'] as const;
export const planSchema = z.enum(PLANS);
export type Plan = z.infer<typeof planSchema>;

/** Roles inside a vendor organization (mirrors Clerk org roles). */
export const ORGANIZATION_ROLES = ['admin', 'member'] as const;
export const organizationRoleSchema = z.enum(ORGANIZATION_ROLES);
export type OrganizationRole = z.infer<typeof organizationRoleSchema>;

/**
 * Operator-console screens. Access to each is granted through console roles
 * in Permify; platform super-admins open every module.
 */
export const CONSOLE_MODULES = [
  'dashboard',
  'organizations',
  'experts',
  'ingestion',
  'documents',
  'compliance',
  'review',
  'explorer',
  'notices',
  'index',
  'queues',
  'system',
  'audit',
] as const;
export const consoleModuleSchema = z.enum(CONSOLE_MODULES);
export type ConsoleModule = z.infer<typeof consoleModuleSchema>;

export const SYNC_RUN_STATUSES = ['running', 'success', 'partial', 'failed'] as const;
export const syncRunStatusSchema = z.enum(SYNC_RUN_STATUSES);
export type SyncRunStatus = z.infer<typeof syncRunStatusSchema>;

/**
 * How Pintell consumes the IFI Aggregator's change feed (docs/MIRROR.md): `off`
 * does nothing, `shadow` compares the feed with the local rows without writing
 * them, `write` applies it in place of Pintell's own ingest.
 */
export const MIRROR_MODES = ['off', 'shadow', 'write'] as const;
export const mirrorModeSchema = z.enum(MIRROR_MODES);
export type MirrorMode = z.infer<typeof mirrorModeSchema>;

export const PARTITION_KINDS = ['recent', 'country', 'country_method'] as const;
export const partitionKindSchema = z.enum(PARTITION_KINDS);
export type PartitionKind = z.infer<typeof partitionKindSchema>;

export const PARTITION_STATUSES = [
  'pending',
  'running',
  'completed',
  'subdivided',
  'failed',
  'skipped',
] as const;
export const partitionStatusSchema = z.enum(PARTITION_STATUSES);
export type PartitionStatus = z.infer<typeof partitionStatusSchema>;

export const CHAT_ROLES = ['user', 'assistant'] as const;
export const chatRoleSchema = z.enum(CHAT_ROLES);
export type ChatRole = z.infer<typeof chatRoleSchema>;

/** What a retrieval chunk was cut from. `record` sources are live database rows, never embedded. */
export const CHUNK_SOURCE_TYPES = ['notice', 'document', 'award'] as const;
export const chunkSourceTypeSchema = z.enum(CHUNK_SOURCE_TYPES);
export type ChunkSourceType = z.infer<typeof chunkSourceTypeSchema>;

export const INDEX_STATUSES = ['indexed', 'empty', 'failed'] as const;
export const indexStatusSchema = z.enum(INDEX_STATUSES);
export type IndexStatus = z.infer<typeof indexStatusSchema>;

/** How search results were produced; anything but `hybrid` is shown to the user as degraded. */
export const RETRIEVAL_MODES = ['hybrid', 'dense', 'lexical'] as const;
export const retrievalModeSchema = z.enum(RETRIEVAL_MODES);
export type RetrievalMode = z.infer<typeof retrievalModeSchema>;

/** Expert directory enums. */
export const DEGREES = ['bachelor', 'master', 'phd'] as const;
export const degreeSchema = z.enum(DEGREES);
export type Degree = z.infer<typeof degreeSchema>;

export const CEFR_LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'] as const;
export const cefrLevelSchema = z.enum(CEFR_LEVELS);
export type CefrLevel = z.infer<typeof cefrLevelSchema>;

export const LANGUAGE_PROFICIENCIES = ['native', 'professional', 'working'] as const;
export const languageProficiencySchema = z.enum(LANGUAGE_PROFICIENCIES);
export type LanguageProficiency = z.infer<typeof languageProficiencySchema>;

/** Shared vocabularies of the expert directory, stored in one table keyed by kind. */
export const TERM_KINDS = [
  'job',
  'skill',
  'language',
  'organization',
  'region',
  'certificate',
] as const;
export const termKindSchema = z.enum(TERM_KINDS);
export type TermKind = z.infer<typeof termKindSchema>;

/** Saved-search alert cadence. */
export const ALERT_FREQUENCIES = ['instant', 'daily', 'weekly', 'off'] as const;
export const alertFrequencySchema = z.enum(ALERT_FREQUENCIES);
export type AlertFrequency = z.infer<typeof alertFrequencySchema>;
