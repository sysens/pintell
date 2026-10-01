CREATE TYPE "public"."alert_frequency" AS ENUM('instant', 'daily', 'weekly', 'off');--> statement-breakpoint
CREATE TYPE "public"."applies_to" AS ENUM('single', 'jv_combined', 'jv_each', 'jv_at_least_one');--> statement-breakpoint
CREATE TYPE "public"."assessment_status" AS ENUM('unrated', 'blocked', 'incomplete', 'eligible');--> statement-breakpoint
CREATE TYPE "public"."bidder_role" AS ENUM('awarded', 'evaluated', 'rejected');--> statement-breakpoint
CREATE TYPE "public"."category_source" AS ENUM('rules', 'ai', 'manual', 'agent');--> statement-breakpoint
CREATE TYPE "public"."cefr_level" AS ENUM('A1', 'A2', 'B1', 'B2', 'C1', 'C2');--> statement-breakpoint
CREATE TYPE "public"."chat_role" AS ENUM('user', 'assistant');--> statement-breakpoint
CREATE TYPE "public"."chunk_source_type" AS ENUM('notice', 'document', 'award');--> statement-breakpoint
CREATE TYPE "public"."console_module" AS ENUM('dashboard', 'organizations', 'experts', 'ingestion', 'documents', 'compliance', 'review', 'explorer', 'notices', 'index', 'queues', 'system', 'audit');--> statement-breakpoint
CREATE TYPE "public"."consulting_audience" AS ENUM('firm', 'individual');--> statement-breakpoint
CREATE TYPE "public"."consulting_subcategory" AS ENUM('engineering', 'audit', 'environment_social', 'training', 'research', 'it_advisory', 'legal_procurement', 'management', 'other');--> statement-breakpoint
CREATE TYPE "public"."deadline_precision" AS ENUM('exact', 'approximate_zone', 'end_of_day_utc');--> statement-breakpoint
CREATE TYPE "public"."declaration" AS ENUM('yes', 'no');--> statement-breakpoint
CREATE TYPE "public"."degree" AS ENUM('bachelor', 'master', 'phd');--> statement-breakpoint
CREATE TYPE "public"."document_format" AS ENUM('pdf', 'docx', 'xlsx', 'html', 'text');--> statement-breakpoint
CREATE TYPE "public"."document_kind" AS ENUM('tor', 'bidding', 'project_doc', 'esrs', 'other');--> statement-breakpoint
CREATE TYPE "public"."document_origin" AS ENUM('mirrored', 'uploaded');--> statement-breakpoint
CREATE TYPE "public"."document_status" AS ENUM('pending', 'awaiting_upload', 'fetched', 'access_denied', 'unreachable', 'no_text', 'rejected');--> statement-breakpoint
CREATE TYPE "public"."email_source" AS ENUM('pattern', 'verified');--> statement-breakpoint
CREATE TYPE "public"."extraction_layer" AS ENUM('L1', 'L2', 'L3');--> statement-breakpoint
CREATE TYPE "public"."extraction_run_status" AS ENUM('running', 'ok', 'failed');--> statement-breakpoint
CREATE TYPE "public"."grounding" AS ENUM('verified', 'not_found', 'unchecked');--> statement-breakpoint
CREATE TYPE "public"."importance" AS ENUM('high', 'medium', 'low');--> statement-breakpoint
CREATE TYPE "public"."index_status" AS ENUM('indexed', 'empty', 'failed');--> statement-breakpoint
CREATE TYPE "public"."language_proficiency" AS ENUM('native', 'professional', 'working');--> statement-breakpoint
CREATE TYPE "public"."locale" AS ENUM('uz', 'en', 'ru');--> statement-breakpoint
CREATE TYPE "public"."notice_source" AS ENUM('worldbank', 'adb', 'ebrd');--> statement-breakpoint
CREATE TYPE "public"."organization_kind" AS ENUM('firm', 'contractor', 'individual');--> statement-breakpoint
CREATE TYPE "public"."organization_role" AS ENUM('admin', 'member');--> statement-breakpoint
CREATE TYPE "public"."organization_status" AS ENUM('pending', 'confirmed', 'rejected');--> statement-breakpoint
CREATE TYPE "public"."partition_kind" AS ENUM('recent', 'country', 'country_method');--> statement-breakpoint
CREATE TYPE "public"."partition_status" AS ENUM('pending', 'running', 'completed', 'subdivided', 'failed', 'skipped');--> statement-breakpoint
CREATE TYPE "public"."plan" AS ENUM('trial', 'standard', 'enterprise');--> statement-breakpoint
CREATE TYPE "public"."retrieval_mode" AS ENUM('hybrid', 'dense', 'lexical');--> statement-breakpoint
CREATE TYPE "public"."review_status" AS ENUM('not_required', 'pending', 'approved', 'rejected');--> statement-breakpoint
CREATE TYPE "public"."sync_run_status" AS ENUM('running', 'success', 'partial', 'failed');--> statement-breakpoint
CREATE TYPE "public"."tender_category" AS ENUM('construction', 'consulting', 'supply', 'services', 'it', 'other', 'unknown');--> statement-breakpoint
CREATE TYPE "public"."term_kind" AS ENUM('job', 'skill', 'language', 'organization', 'region', 'certificate');--> statement-breakpoint
CREATE TABLE "console_role_members" (
	"role_id" uuid NOT NULL,
	"user_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "console_role_members_role_id_user_id_pk" PRIMARY KEY("role_id","user_id")
);
--> statement-breakpoint
CREATE TABLE "console_roles" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"description" text,
	"modules" "console_module"[] DEFAULT '{}'::console_module[] NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "console_roles_name_key" UNIQUE("name")
);
--> statement-breakpoint
CREATE TABLE "organization_members" (
	"organization_id" text NOT NULL,
	"user_id" text NOT NULL,
	"role" "organization_role" DEFAULT 'member' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "organization_members_organization_id_user_id_pk" PRIMARY KEY("organization_id","user_id")
);
--> statement-breakpoint
CREATE TABLE "organizations" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"slug" text,
	"kind" "organization_kind",
	"country" text,
	"status" "organization_status" DEFAULT 'pending' NOT NULL,
	"plan" "plan" DEFAULT 'trial' NOT NULL,
	"token_limit_override" integer,
	"reviewed_by_user_id" text,
	"reviewed_at" timestamp with time zone,
	"review_note" text,
	"consented_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "organizations_token_limit_non_negative" CHECK ("organizations"."token_limit_override" is null or "organizations"."token_limit_override" >= 0)
);
--> statement-breakpoint
CREATE TABLE "quota_policy" (
	"id" smallint PRIMARY KEY DEFAULT 1 NOT NULL,
	"default_monthly_tokens" integer DEFAULT 500000 NOT NULL,
	"plan_limits" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by_user_id" text,
	CONSTRAINT "quota_policy_singleton" CHECK ("quota_policy"."id" = 1),
	CONSTRAINT "quota_policy_default_non_negative" CHECK ("quota_policy"."default_monthly_tokens" >= 0)
);
--> statement-breakpoint
CREATE TABLE "token_usage" (
	"organization_id" text NOT NULL,
	"period" char(7) NOT NULL,
	"used_tokens" bigint DEFAULT 0 NOT NULL,
	"reserved_tokens" bigint DEFAULT 0 NOT NULL,
	"input_tokens" bigint DEFAULT 0 NOT NULL,
	"output_tokens" bigint DEFAULT 0 NOT NULL,
	"requests" integer DEFAULT 0 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "token_usage_organization_id_period_pk" PRIMARY KEY("organization_id","period"),
	CONSTRAINT "token_usage_period_format" CHECK ("token_usage"."period" ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
	CONSTRAINT "token_usage_non_negative" CHECK ("token_usage"."used_tokens" >= 0 and "token_usage"."reserved_tokens" >= 0 and "token_usage"."requests" >= 0)
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" text PRIMARY KEY NOT NULL,
	"email" text,
	"phone" text,
	"full_name" text,
	"image_url" text,
	"locale" "locale",
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_seen_at" timestamp with time zone,
	"deleted_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "notifications" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"organization_id" text,
	"type" text NOT NULL,
	"payload" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"read_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "saved_searches" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" text NOT NULL,
	"user_id" text NOT NULL,
	"name" text NOT NULL,
	"filters" jsonb NOT NULL,
	"frequency" "alert_frequency" NOT NULL,
	"last_notified_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "audit_log" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "audit_log_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"actor_user_id" text,
	"organization_id" text,
	"action" text NOT NULL,
	"target_type" text NOT NULL,
	"target_id" text,
	"metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"ip" text,
	"user_agent" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "award_bidders" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "award_bidders_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"notice_id" text NOT NULL,
	"role" "bidder_role" NOT NULL,
	"position" integer NOT NULL,
	"name" text NOT NULL,
	"name_key" text NOT NULL,
	"reference" text,
	"address" text,
	"country" text,
	"price" numeric(18, 2),
	"currency" text,
	"rejection_reason" text,
	"jv_members" jsonb DEFAULT '[]'::jsonb NOT NULL,
	CONSTRAINT "award_bidders_notice_role_position_key" UNIQUE("notice_id","role","position"),
	CONSTRAINT "award_bidders_position_non_negative" CHECK ("award_bidders"."position" >= 0)
);
--> statement-breakpoint
CREATE TABLE "contract_awards" (
	"notice_id" text PRIMARY KEY NOT NULL,
	"award_date" date,
	"contract_duration" text,
	"currency" text,
	"bid_opening_price" numeric(18, 2),
	"evaluated_price" numeric(18, 2),
	"contract_price" numeric(18, 2),
	"supplier_name" text,
	"supplier_name_key" text,
	"supplier_country" text,
	"supplier_website" text,
	"supplier_website_source" text,
	"supplier_website_checked_at" timestamp with time zone,
	"is_anonymous" boolean DEFAULT false NOT NULL,
	"parser_version" integer NOT NULL,
	"parsed_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "contract_awards_anonymous_has_no_supplier" CHECK (not "contract_awards"."is_anonymous" or "contract_awards"."supplier_name" is null)
);
--> statement-breakpoint
CREATE TABLE "chat_conversations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"organization_id" text NOT NULL,
	"notice_id" text,
	"title" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_message_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "chat_messages" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"conversation_id" uuid NOT NULL,
	"role" "chat_role" NOT NULL,
	"text" text NOT NULL,
	"claims" jsonb,
	"sources" jsonb,
	"retrieval" "retrieval_mode",
	"degraded_reason" text,
	"unsupported_claims" integer DEFAULT 0 NOT NULL,
	"model" text,
	"route_tier" text,
	"cache_tier" text,
	"prompt_version" text,
	"latency_ms" integer,
	"input_tokens" integer DEFAULT 0 NOT NULL,
	"output_tokens" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "chat_messages_unsupported_non_negative" CHECK ("chat_messages"."unsupported_claims" >= 0)
);
--> statement-breakpoint
CREATE TABLE "evaluation_criteria" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"notice_id" text NOT NULL,
	"run_id" uuid,
	"owner_organization_id" text,
	"layer" "extraction_layer" NOT NULL,
	"evidence_quote" text NOT NULL,
	"source_document_id" uuid,
	"grounding" "grounding" DEFAULT 'unchecked' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"criterion" text NOT NULL,
	"weight_percent" real,
	"ordinal" smallint DEFAULT 0 NOT NULL,
	CONSTRAINT "evaluation_criteria_weight_range" CHECK ("evaluation_criteria"."weight_percent" is null or "evaluation_criteria"."weight_percent" between 0 and 100)
);
--> statement-breakpoint
CREATE TABLE "expert_positions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"notice_id" text NOT NULL,
	"run_id" uuid,
	"owner_organization_id" text,
	"layer" "extraction_layer" NOT NULL,
	"evidence_quote" text NOT NULL,
	"source_document_id" uuid,
	"grounding" "grounding" DEFAULT 'unchecked' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"title" text NOT NULL,
	"role_slug" text,
	"count" smallint DEFAULT 1 NOT NULL,
	"is_mandatory" boolean DEFAULT true NOT NULL,
	CONSTRAINT "expert_positions_count_positive" CHECK ("expert_positions"."count" >= 1)
);
--> statement-breakpoint
CREATE TABLE "notice_summaries" (
	"notice_id" text PRIMARY KEY NOT NULL,
	"scope_summary" text NOT NULL,
	"scope_summary_uz" text,
	"scope_summary_ru" text,
	"extraction_confidence" real,
	"review_status" "review_status" DEFAULT 'not_required' NOT NULL,
	"reviewed_by_user_id" text,
	"reviewed_at" timestamp with time zone,
	"run_id" uuid,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "notice_summaries_confidence_range" CHECK ("notice_summaries"."extraction_confidence" is null or "notice_summaries"."extraction_confidence" between 0 and 1)
);
--> statement-breakpoint
CREATE TABLE "required_documents" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"notice_id" text NOT NULL,
	"run_id" uuid,
	"owner_organization_id" text,
	"layer" "extraction_layer" NOT NULL,
	"evidence_quote" text NOT NULL,
	"source_document_id" uuid,
	"grounding" "grounding" DEFAULT 'unchecked' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"name" text NOT NULL,
	"ordinal" smallint DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "requirements" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"notice_id" text NOT NULL,
	"run_id" uuid,
	"owner_organization_id" text,
	"layer" "extraction_layer" NOT NULL,
	"evidence_quote" text NOT NULL,
	"source_document_id" uuid,
	"grounding" "grounding" DEFAULT 'unchecked' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"key" text NOT NULL,
	"label" text NOT NULL,
	"label_uz" text NOT NULL,
	"label_ru" text NOT NULL,
	"expression" jsonb NOT NULL,
	"applies_to" "applies_to" DEFAULT 'single' NOT NULL,
	"is_mandatory" boolean DEFAULT true NOT NULL,
	"importance" "importance" NOT NULL,
	"confidence" real NOT NULL,
	"review_status" "review_status" DEFAULT 'not_required' NOT NULL,
	"reviewed_by_user_id" text,
	"reviewed_at" timestamp with time zone,
	"review_note" text,
	CONSTRAINT "requirements_confidence_range" CHECK ("requirements"."confidence" between 0 and 1)
);
--> statement-breakpoint
CREATE TABLE "extraction_runs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"notice_id" text NOT NULL,
	"document_id" uuid,
	"owner_organization_id" text,
	"layers" "extraction_layer"[] NOT NULL,
	"model" text,
	"prompt_version" text,
	"status" "extraction_run_status" DEFAULT 'running' NOT NULL,
	"input_tokens" integer DEFAULT 0 NOT NULL,
	"output_tokens" integer DEFAULT 0 NOT NULL,
	"cache_read_tokens" integer DEFAULT 0 NOT NULL,
	"cache_write_tokens" integer DEFAULT 0 NOT NULL,
	"cost_usd" numeric(12, 6) DEFAULT '0' NOT NULL,
	"duration_ms" integer,
	"error" text,
	"stats" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"finished_at" timestamp with time zone,
	CONSTRAINT "extraction_runs_layers_not_empty" CHECK (cardinality("extraction_runs"."layers") > 0),
	CONSTRAINT "extraction_runs_cost_non_negative" CHECK ("extraction_runs"."cost_usd" >= 0)
);
--> statement-breakpoint
CREATE TABLE "requirement_keys" (
	"key" text PRIMARY KEY NOT NULL,
	"label_en" text NOT NULL,
	"label_uz" text NOT NULL,
	"label_ru" text NOT NULL,
	"description" text,
	"is_canonical" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "requirement_keys_key_format" CHECK ("requirement_keys"."key" ~ '^[a-z][a-z0-9_]{1,63}$' or "requirement_keys"."key" ~ '^other:[a-z][a-z0-9_]{1,56}$'),
	CONSTRAINT "requirement_keys_canonical_not_other" CHECK (not ("requirement_keys"."is_canonical" and "requirement_keys"."key" like 'other:%'))
);
--> statement-breakpoint
CREATE TABLE "compliance_scores" (
	"organization_id" text NOT NULL,
	"notice_id" text NOT NULL,
	"status" "assessment_status" NOT NULL,
	"score" real NOT NULL,
	"ceiling" real NOT NULL,
	"earned" real NOT NULL,
	"open_weight" real NOT NULL,
	"lost" real NOT NULL,
	"total" real NOT NULL,
	"requirements" integer NOT NULL,
	"satisfied" integer NOT NULL,
	"blocked" boolean NOT NULL,
	"computed_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "compliance_scores_organization_id_notice_id_pk" PRIMARY KEY("organization_id","notice_id"),
	CONSTRAINT "compliance_scores_fractions" CHECK ("compliance_scores"."score" between 0 and 1 and "compliance_scores"."ceiling" between 0 and 1)
);
--> statement-breakpoint
CREATE TABLE "declarations" (
	"organization_id" text NOT NULL,
	"requirement_id" uuid NOT NULL,
	"answer" "declaration" NOT NULL,
	"updated_by_user_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "declarations_organization_id_requirement_id_pk" PRIMARY KEY("organization_id","requirement_id")
);
--> statement-breakpoint
CREATE TABLE "match_scores" (
	"organization_id" text NOT NULL,
	"notice_id" text NOT NULL,
	"score" smallint NOT NULL,
	"hard_eligibility_pass" boolean,
	"breakdown" jsonb NOT NULL,
	"explanation" text,
	"scorer_version" integer NOT NULL,
	"computed_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "match_scores_organization_id_notice_id_pk" PRIMARY KEY("organization_id","notice_id"),
	CONSTRAINT "match_scores_score_range" CHECK ("match_scores"."score" between 0 and 100)
);
--> statement-breakpoint
CREATE TABLE "vendor_profiles" (
	"organization_id" text PRIMARY KEY NOT NULL,
	"capability" jsonb DEFAULT '{"scalars":{},"collections":{}}'::jsonb NOT NULL,
	"sectors" text[] DEFAULT '{}'::text[] NOT NULL,
	"countries" text[] DEFAULT '{}'::text[] NOT NULL,
	"updated_by_user_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "document_spans" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "document_spans_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"document_id" uuid NOT NULL,
	"span_id" text NOT NULL,
	"page" integer NOT NULL,
	"ordinal" integer NOT NULL,
	"text" text NOT NULL,
	"x0" real NOT NULL,
	"top" real NOT NULL,
	"x1" real NOT NULL,
	"bottom" real NOT NULL,
	"page_width" real NOT NULL,
	"page_height" real NOT NULL,
	CONSTRAINT "document_spans_document_span_key" UNIQUE("document_id","span_id"),
	CONSTRAINT "document_spans_page_positive" CHECK ("document_spans"."page" >= 1)
);
--> statement-breakpoint
CREATE TABLE "document_texts" (
	"document_id" uuid PRIMARY KEY NOT NULL,
	"text" text NOT NULL,
	"truncated" boolean DEFAULT false NOT NULL,
	"extracted_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "documents" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"url" text,
	"url_hash" text,
	"sha256" text,
	"kind" "document_kind" DEFAULT 'other' NOT NULL,
	"origin" "document_origin" NOT NULL,
	"owner_organization_id" text,
	"uploaded_by_user_id" text,
	"status" "document_status" DEFAULT 'pending' NOT NULL,
	"http_status" smallint,
	"content_type" text,
	"format" "document_format",
	"size_bytes" bigint,
	"storage_key" text,
	"filename" text,
	"title" text,
	"page_count" integer,
	"has_text_layer" boolean,
	"text_chars" integer DEFAULT 0 NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"last_attempt_at" timestamp with time zone,
	"next_attempt_at" timestamp with time zone,
	"last_error" text,
	"fetched_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "documents_owner_matches_origin" CHECK (("documents"."origin" = 'uploaded') = ("documents"."owner_organization_id" is not null)),
	CONSTRAINT "documents_mirrored_has_url" CHECK ("documents"."origin" <> 'mirrored' or "documents"."url" is not null),
	CONSTRAINT "documents_url_hash_with_url" CHECK (("documents"."url" is null) = ("documents"."url_hash" is null)),
	CONSTRAINT "documents_sha256_hex" CHECK ("documents"."sha256" is null or "documents"."sha256" ~ '^[0-9a-f]{64}$'),
	CONSTRAINT "documents_attempts_non_negative" CHECK ("documents"."attempts" >= 0)
);
--> statement-breakpoint
CREATE TABLE "notice_documents" (
	"notice_id" text NOT NULL,
	"document_id" uuid NOT NULL,
	"kind" "document_kind" DEFAULT 'other' NOT NULL,
	"link_text" text,
	"discovered_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "notice_documents_notice_id_document_id_pk" PRIMARY KEY("notice_id","document_id")
);
--> statement-breakpoint
CREATE TABLE "expert_certifications" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"expert_id" uuid NOT NULL,
	"certificate_term_id" uuid NOT NULL,
	"issuer_term_id" uuid,
	"issued_on" date,
	"expires_on" date,
	"credential_id" text,
	"purpose" text,
	"ordinal" smallint DEFAULT 0 NOT NULL,
	CONSTRAINT "expert_certifications_period_in_order" CHECK ("expert_certifications"."issued_on" is null or "expert_certifications"."expires_on" is null or "expert_certifications"."expires_on" >= "expert_certifications"."issued_on")
);
--> statement-breakpoint
CREATE TABLE "expert_educations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"expert_id" uuid NOT NULL,
	"institution_term_id" uuid,
	"degree" "degree",
	"field_of_study" text,
	"grade" text,
	"description" text,
	"start_date" date,
	"end_date" date,
	"ordinal" smallint DEFAULT 0 NOT NULL,
	CONSTRAINT "expert_educations_period_in_order" CHECK ("expert_educations"."start_date" is null or "expert_educations"."end_date" is null or "expert_educations"."end_date" >= "expert_educations"."start_date")
);
--> statement-breakpoint
CREATE TABLE "expert_experiences" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"expert_id" uuid NOT NULL,
	"organization_term_id" uuid,
	"job_term_id" uuid,
	"region_term_id" uuid,
	"position_title" text,
	"country" text,
	"start_date" date,
	"end_date" date,
	"information_html" text,
	"ordinal" smallint DEFAULT 0 NOT NULL,
	CONSTRAINT "expert_experiences_period_in_order" CHECK ("expert_experiences"."start_date" is null or "expert_experiences"."end_date" is null or "expert_experiences"."end_date" >= "expert_experiences"."start_date")
);
--> statement-breakpoint
CREATE TABLE "expert_languages" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"expert_id" uuid NOT NULL,
	"language_term_id" uuid NOT NULL,
	"level" "cefr_level",
	"proficiency" "language_proficiency",
	"ordinal" smallint DEFAULT 0 NOT NULL,
	CONSTRAINT "expert_languages_expert_language_key" UNIQUE("expert_id","language_term_id")
);
--> statement-breakpoint
CREATE TABLE "expert_organizations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"expert_id" uuid NOT NULL,
	"organization_term_id" uuid NOT NULL,
	"role" text,
	"start_date" date,
	"end_date" date,
	"ordinal" smallint DEFAULT 0 NOT NULL,
	CONSTRAINT "expert_organizations_period_in_order" CHECK ("expert_organizations"."start_date" is null or "expert_organizations"."end_date" is null or "expert_organizations"."end_date" >= "expert_organizations"."start_date")
);
--> statement-breakpoint
CREATE TABLE "expert_categories" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"slug" text NOT NULL,
	"name_en" text NOT NULL,
	"name_uz" text NOT NULL,
	"name_ru" text NOT NULL,
	"position" smallint DEFAULT 0 NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "expert_categories_slug_key" UNIQUE("slug"),
	CONSTRAINT "expert_categories_slug_format" CHECK ("expert_categories"."slug" ~ '^[a-z0-9]+(-[a-z0-9]+)*$')
);
--> statement-breakpoint
CREATE TABLE "expert_term_links" (
	"expert_id" uuid NOT NULL,
	"term_id" uuid NOT NULL,
	CONSTRAINT "expert_term_links_expert_id_term_id_pk" PRIMARY KEY("expert_id","term_id")
);
--> statement-breakpoint
CREATE TABLE "expert_type_links" (
	"expert_id" uuid NOT NULL,
	"type_slug" text NOT NULL,
	CONSTRAINT "expert_type_links_expert_id_type_slug_pk" PRIMARY KEY("expert_id","type_slug")
);
--> statement-breakpoint
CREATE TABLE "expert_types" (
	"slug" text PRIMARY KEY NOT NULL,
	"parent_slug" text,
	"name_en" text NOT NULL,
	"name_uz" text NOT NULL,
	"name_ru" text NOT NULL,
	"signal_terms" text[] DEFAULT '{}'::text[] NOT NULL,
	"position" smallint DEFAULT 0 NOT NULL,
	CONSTRAINT "expert_types_not_own_parent" CHECK ("expert_types"."parent_slug" is null or "expert_types"."parent_slug" <> "expert_types"."slug"),
	CONSTRAINT "expert_types_slug_format" CHECK ("expert_types"."slug" ~ '^[a-z0-9]+(-[a-z0-9]+)*$')
);
--> statement-breakpoint
CREATE TABLE "experts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"full_name" text NOT NULL,
	"identity_key" text NOT NULL,
	"photo_key" text,
	"brief_info" text,
	"about" text,
	"contact_info" text,
	"category_id" uuid NOT NULL,
	"linkedin_url" text,
	"added_by_user_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "experts_identity_key_key" UNIQUE("identity_key"),
	CONSTRAINT "experts_identity_key_hex" CHECK ("experts"."identity_key" ~ '^[0-9a-f]{64}$')
);
--> statement-breakpoint
CREATE TABLE "terms" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"kind" "term_kind" NOT NULL,
	"name" text NOT NULL,
	"normalized_name" text NOT NULL,
	"role_slug" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "terms_kind_normalized_name_key" UNIQUE("kind","normalized_name"),
	CONSTRAINT "terms_role_only_for_jobs" CHECK ("terms"."role_slug" is null or "terms"."kind" = 'job'),
	CONSTRAINT "terms_name_not_blank" CHECK (length(btrim("terms"."normalized_name")) > 0)
);
--> statement-breakpoint
CREATE TABLE "backfill_partitions" (
	"id" text PRIMARY KEY NOT NULL,
	"kind" "partition_kind" NOT NULL,
	"label" text,
	"filters" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"parent_id" text,
	"status" "partition_status" DEFAULT 'pending' NOT NULL,
	"next_offset" integer DEFAULT 0 NOT NULL,
	"total" integer,
	"pages_done" integer DEFAULT 0 NOT NULL,
	"pages_failed" integer DEFAULT 0 NOT NULL,
	"created_count" integer DEFAULT 0 NOT NULL,
	"updated_count" integer DEFAULT 0 NOT NULL,
	"unchanged_count" integer DEFAULT 0 NOT NULL,
	"last_error" text,
	"lease_until" timestamp with time zone,
	"started_at" timestamp with time zone,
	"completed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "backfill_partitions_next_offset_non_negative" CHECK ("backfill_partitions"."next_offset" >= 0)
);
--> statement-breakpoint
CREATE TABLE "fx_rates" (
	"currency" varchar(3) NOT NULL,
	"rate_date" date NOT NULL,
	"units_per_usd" numeric(20, 10) NOT NULL,
	"source" text NOT NULL,
	"fetched_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "fx_rates_currency_rate_date_pk" PRIMARY KEY("currency","rate_date"),
	CONSTRAINT "fx_rates_currency_iso" CHECK ("fx_rates"."currency" ~ '^[A-Z]{3}$'),
	CONSTRAINT "fx_rates_units_positive" CHECK ("fx_rates"."units_per_usd" > 0)
);
--> statement-breakpoint
CREATE TABLE "sync_runs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"source" "notice_source" NOT NULL,
	"trigger" text NOT NULL,
	"status" "sync_run_status" DEFAULT 'running' NOT NULL,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"finished_at" timestamp with time zone,
	"pages_fetched" integer DEFAULT 0 NOT NULL,
	"pages_failed" integer DEFAULT 0 NOT NULL,
	"notices_seen" integer DEFAULT 0 NOT NULL,
	"created_count" integer DEFAULT 0 NOT NULL,
	"updated_count" integer DEFAULT 0 NOT NULL,
	"unchanged_count" integer DEFAULT 0 NOT NULL,
	"failed_count" integer DEFAULT 0 NOT NULL,
	"out_of_scope_count" integer DEFAULT 0 NOT NULL,
	"upstream_total" integer,
	"error" text,
	"details" jsonb DEFAULT '{}'::jsonb NOT NULL
);
--> statement-breakpoint
CREATE TABLE "team_leads" (
	"slug" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"title" text,
	"unit" text,
	"duty_station" text,
	"email" text,
	"email_source" "email_source",
	"email_confidence" real,
	"summary" text,
	"bio" text,
	"profile_url" text,
	"bank_page_url" text,
	"photo_url" text,
	"links" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"bank_page_checked_at" timestamp with time zone,
	"enriched_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "team_leads_email_confidence_range" CHECK ("team_leads"."email_confidence" is null or "team_leads"."email_confidence" between 0 and 1),
	CONSTRAINT "team_leads_email_has_source" CHECK ("team_leads"."email" is null or "team_leads"."email_source" is not null)
);
--> statement-breakpoint
CREATE TABLE "project_documents" (
	"id" text PRIMARY KEY NOT NULL,
	"project_id" text NOT NULL,
	"title" text,
	"doc_type" text,
	"doc_date" date,
	"url" text,
	"pdf_url" text,
	"text_url" text,
	"language" text,
	"fetched_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "project_team_leads" (
	"project_id" text NOT NULL,
	"team_lead_slug" text NOT NULL,
	"position" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "project_team_leads_project_id_team_lead_slug_pk" PRIMARY KEY("project_id","team_lead_slug")
);
--> statement-breakpoint
CREATE TABLE "projects" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text,
	"country" text,
	"status" text,
	"lending_instrument" text,
	"implementing_agency" text,
	"team_lead_raw" text,
	"sectors" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"themes" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"total_amount_display" text,
	"total_amount_usd" numeric(18, 2),
	"commitment_amount_usd" numeric(18, 2),
	"board_approval_date" date,
	"closing_date" date,
	"esrs_report_no" text,
	"esrs_date" date,
	"esrs_title" text,
	"esrs_pdf_url" text,
	"esrs_page_url" text,
	"documents_count" integer DEFAULT 0 NOT NULL,
	"project_url" text,
	"fetched_at" timestamp with time zone,
	"documents_fetched_at" timestamp with time zone,
	"last_attempt_at" timestamp with time zone,
	"last_error" text,
	"error_count" integer DEFAULT 0 NOT NULL,
	"next_retry_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "projects_error_count_non_negative" CHECK ("projects"."error_count" >= 0),
	CONSTRAINT "projects_documents_count_non_negative" CHECK ("projects"."documents_count" >= 0)
);
--> statement-breakpoint
CREATE TABLE "answer_cache" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"scope_key" text NOT NULL,
	"question_hash" text NOT NULL,
	"question_normalized" text NOT NULL,
	"locale" "locale" NOT NULL,
	"embedding" vector(768) NOT NULL,
	"answer" jsonb NOT NULL,
	"model" text,
	"hit_count" integer DEFAULT 0 NOT NULL,
	"last_hit_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	CONSTRAINT "answer_cache_scope_question_key" UNIQUE("scope_key","question_hash")
);
--> statement-breakpoint
CREATE TABLE "chunks" (
	"id" uuid PRIMARY KEY NOT NULL,
	"source_type" "chunk_source_type" NOT NULL,
	"notice_id" text,
	"document_id" uuid,
	"owner_organization_id" text,
	"ordinal" integer NOT NULL,
	"page" integer,
	"char_start" integer NOT NULL,
	"char_end" integer NOT NULL,
	"heading_path" text,
	"text" text NOT NULL,
	"embedding" vector(768),
	"search_vector" "tsvector" GENERATED ALWAYS AS (to_tsvector('english', "chunks"."text")) STORED,
	"is_award" boolean DEFAULT false NOT NULL,
	"category" "tender_category",
	"subcategory" "consulting_subcategory",
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "chunks_has_source" CHECK ("chunks"."notice_id" is not null or "chunks"."document_id" is not null),
	CONSTRAINT "chunks_offsets_in_order" CHECK ("chunks"."char_start" >= 0 and "chunks"."char_end" >= "chunks"."char_start")
);
--> statement-breakpoint
CREATE TABLE "indexed_sources" (
	"source_key" text PRIMARY KEY NOT NULL,
	"kind" "chunk_source_type" NOT NULL,
	"notice_id" text,
	"document_id" uuid,
	"content_hash" text NOT NULL,
	"chunk_count" integer DEFAULT 0 NOT NULL,
	"status" "index_status" NOT NULL,
	"embed_model" text,
	"pipeline_version" integer NOT NULL,
	"error" text,
	"indexed_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "similar_awards" (
	"notice_id" text NOT NULL,
	"award_notice_id" text NOT NULL,
	"score" real NOT NULL,
	"passage" text NOT NULL,
	"chunk_id" uuid,
	"algo_version" integer NOT NULL,
	"computed_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "similar_awards_notice_id_award_notice_id_pk" PRIMARY KEY("notice_id","award_notice_id"),
	CONSTRAINT "similar_awards_not_self" CHECK ("similar_awards"."notice_id" <> "similar_awards"."award_notice_id")
);
--> statement-breakpoint
CREATE TABLE "notices" (
	"id" text PRIMARY KEY NOT NULL,
	"source" "notice_source" NOT NULL,
	"notice_type" text,
	"notice_status" text,
	"notice_language" text,
	"title" text,
	"notice_date" date,
	"submission_date" date,
	"deadline_date" date,
	"deadline_time_raw" text,
	"deadline_at" timestamp with time zone,
	"deadline_time_zone" text,
	"deadline_precision" "deadline_precision",
	"country" text,
	"countries" text[] DEFAULT '{}'::text[] NOT NULL,
	"project_id" text,
	"project_name" text,
	"bid_reference" text,
	"procurement_group" text,
	"procurement_method_code" text,
	"procurement_method_name" text,
	"contact_name" text,
	"contact_organization" text,
	"contact_address" text,
	"contact_city" text,
	"contact_country" text,
	"contact_phone" text,
	"contact_email" text,
	"contact_web_url" text,
	"category" "tender_category" DEFAULT 'unknown' NOT NULL,
	"category_source" "category_source",
	"category_confidence" real,
	"category_rationale" text,
	"category_updated_at" timestamp with time zone,
	"subcategory" "consulting_subcategory",
	"subcategory_confidence" real,
	"consulting_audience" "consulting_audience",
	"body_html" text,
	"body_raw" text,
	"estimated_value" numeric(18, 2),
	"currency" varchar(3),
	"content_hash" text,
	"listing_hash" text,
	"detail_fetched_at" timestamp with time zone,
	"raw_payload" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_synced_at" timestamp with time zone DEFAULT now() NOT NULL,
	"search_vector" "tsvector" GENERATED ALWAYS AS (setweight(to_tsvector('english', coalesce("notices"."title", '')), 'A') || setweight(to_tsvector('english', coalesce("notices"."project_name", '') || ' ' || coalesce("notices"."bid_reference", '') || ' ' || coalesce("notices"."contact_organization", '')), 'B') || setweight(to_tsvector('english', coalesce("notices"."body_html", '')), 'C')) STORED,
	CONSTRAINT "notices_category_confidence_range" CHECK ("notices"."category_confidence" is null or "notices"."category_confidence" between 0 and 1),
	CONSTRAINT "notices_subcategory_confidence_range" CHECK ("notices"."subcategory_confidence" is null or "notices"."subcategory_confidence" between 0 and 1),
	CONSTRAINT "notices_subcategory_requires_consulting" CHECK ("notices"."subcategory" is null or "notices"."category" = 'consulting'),
	CONSTRAINT "notices_audience_requires_consulting" CHECK ("notices"."consulting_audience" is null or "notices"."category" = 'consulting'),
	CONSTRAINT "notices_currency_iso" CHECK ("notices"."currency" is null or "notices"."currency" ~ '^[A-Z]{3}$')
);
--> statement-breakpoint
ALTER TABLE "console_role_members" ADD CONSTRAINT "console_role_members_role_id_console_roles_id_fk" FOREIGN KEY ("role_id") REFERENCES "public"."console_roles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "console_role_members" ADD CONSTRAINT "console_role_members_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "organization_members" ADD CONSTRAINT "organization_members_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "organization_members" ADD CONSTRAINT "organization_members_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "organizations" ADD CONSTRAINT "organizations_reviewed_by_user_id_users_id_fk" FOREIGN KEY ("reviewed_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quota_policy" ADD CONSTRAINT "quota_policy_updated_by_user_id_users_id_fk" FOREIGN KEY ("updated_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "token_usage" ADD CONSTRAINT "token_usage_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "saved_searches" ADD CONSTRAINT "saved_searches_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "saved_searches" ADD CONSTRAINT "saved_searches_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "award_bidders" ADD CONSTRAINT "award_bidders_notice_id_contract_awards_notice_id_fk" FOREIGN KEY ("notice_id") REFERENCES "public"."contract_awards"("notice_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contract_awards" ADD CONSTRAINT "contract_awards_notice_id_notices_id_fk" FOREIGN KEY ("notice_id") REFERENCES "public"."notices"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "chat_conversations" ADD CONSTRAINT "chat_conversations_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "chat_conversations" ADD CONSTRAINT "chat_conversations_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "chat_conversations" ADD CONSTRAINT "chat_conversations_notice_id_notices_id_fk" FOREIGN KEY ("notice_id") REFERENCES "public"."notices"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "chat_messages" ADD CONSTRAINT "chat_messages_conversation_id_chat_conversations_id_fk" FOREIGN KEY ("conversation_id") REFERENCES "public"."chat_conversations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "evaluation_criteria" ADD CONSTRAINT "evaluation_criteria_notice_id_notices_id_fk" FOREIGN KEY ("notice_id") REFERENCES "public"."notices"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "evaluation_criteria" ADD CONSTRAINT "evaluation_criteria_run_id_extraction_runs_id_fk" FOREIGN KEY ("run_id") REFERENCES "public"."extraction_runs"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "evaluation_criteria" ADD CONSTRAINT "evaluation_criteria_owner_organization_id_organizations_id_fk" FOREIGN KEY ("owner_organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "evaluation_criteria" ADD CONSTRAINT "evaluation_criteria_source_document_id_documents_id_fk" FOREIGN KEY ("source_document_id") REFERENCES "public"."documents"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "expert_positions" ADD CONSTRAINT "expert_positions_notice_id_notices_id_fk" FOREIGN KEY ("notice_id") REFERENCES "public"."notices"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "expert_positions" ADD CONSTRAINT "expert_positions_run_id_extraction_runs_id_fk" FOREIGN KEY ("run_id") REFERENCES "public"."extraction_runs"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "expert_positions" ADD CONSTRAINT "expert_positions_owner_organization_id_organizations_id_fk" FOREIGN KEY ("owner_organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "expert_positions" ADD CONSTRAINT "expert_positions_source_document_id_documents_id_fk" FOREIGN KEY ("source_document_id") REFERENCES "public"."documents"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "expert_positions" ADD CONSTRAINT "expert_positions_role_slug_expert_types_slug_fk" FOREIGN KEY ("role_slug") REFERENCES "public"."expert_types"("slug") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notice_summaries" ADD CONSTRAINT "notice_summaries_notice_id_notices_id_fk" FOREIGN KEY ("notice_id") REFERENCES "public"."notices"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notice_summaries" ADD CONSTRAINT "notice_summaries_reviewed_by_user_id_users_id_fk" FOREIGN KEY ("reviewed_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notice_summaries" ADD CONSTRAINT "notice_summaries_run_id_extraction_runs_id_fk" FOREIGN KEY ("run_id") REFERENCES "public"."extraction_runs"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "required_documents" ADD CONSTRAINT "required_documents_notice_id_notices_id_fk" FOREIGN KEY ("notice_id") REFERENCES "public"."notices"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "required_documents" ADD CONSTRAINT "required_documents_run_id_extraction_runs_id_fk" FOREIGN KEY ("run_id") REFERENCES "public"."extraction_runs"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "required_documents" ADD CONSTRAINT "required_documents_owner_organization_id_organizations_id_fk" FOREIGN KEY ("owner_organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "required_documents" ADD CONSTRAINT "required_documents_source_document_id_documents_id_fk" FOREIGN KEY ("source_document_id") REFERENCES "public"."documents"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "requirements" ADD CONSTRAINT "requirements_notice_id_notices_id_fk" FOREIGN KEY ("notice_id") REFERENCES "public"."notices"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "requirements" ADD CONSTRAINT "requirements_run_id_extraction_runs_id_fk" FOREIGN KEY ("run_id") REFERENCES "public"."extraction_runs"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "requirements" ADD CONSTRAINT "requirements_owner_organization_id_organizations_id_fk" FOREIGN KEY ("owner_organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "requirements" ADD CONSTRAINT "requirements_source_document_id_documents_id_fk" FOREIGN KEY ("source_document_id") REFERENCES "public"."documents"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "requirements" ADD CONSTRAINT "requirements_key_requirement_keys_key_fk" FOREIGN KEY ("key") REFERENCES "public"."requirement_keys"("key") ON DELETE restrict ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "requirements" ADD CONSTRAINT "requirements_reviewed_by_user_id_users_id_fk" FOREIGN KEY ("reviewed_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "extraction_runs" ADD CONSTRAINT "extraction_runs_notice_id_notices_id_fk" FOREIGN KEY ("notice_id") REFERENCES "public"."notices"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "extraction_runs" ADD CONSTRAINT "extraction_runs_document_id_documents_id_fk" FOREIGN KEY ("document_id") REFERENCES "public"."documents"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "extraction_runs" ADD CONSTRAINT "extraction_runs_owner_organization_id_organizations_id_fk" FOREIGN KEY ("owner_organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "compliance_scores" ADD CONSTRAINT "compliance_scores_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "compliance_scores" ADD CONSTRAINT "compliance_scores_notice_id_notices_id_fk" FOREIGN KEY ("notice_id") REFERENCES "public"."notices"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "declarations" ADD CONSTRAINT "declarations_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "declarations" ADD CONSTRAINT "declarations_requirement_id_requirements_id_fk" FOREIGN KEY ("requirement_id") REFERENCES "public"."requirements"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "declarations" ADD CONSTRAINT "declarations_updated_by_user_id_users_id_fk" FOREIGN KEY ("updated_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "match_scores" ADD CONSTRAINT "match_scores_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "match_scores" ADD CONSTRAINT "match_scores_notice_id_notices_id_fk" FOREIGN KEY ("notice_id") REFERENCES "public"."notices"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "vendor_profiles" ADD CONSTRAINT "vendor_profiles_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "vendor_profiles" ADD CONSTRAINT "vendor_profiles_updated_by_user_id_users_id_fk" FOREIGN KEY ("updated_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "document_spans" ADD CONSTRAINT "document_spans_document_id_documents_id_fk" FOREIGN KEY ("document_id") REFERENCES "public"."documents"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "document_texts" ADD CONSTRAINT "document_texts_document_id_documents_id_fk" FOREIGN KEY ("document_id") REFERENCES "public"."documents"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "documents" ADD CONSTRAINT "documents_owner_organization_id_organizations_id_fk" FOREIGN KEY ("owner_organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "documents" ADD CONSTRAINT "documents_uploaded_by_user_id_users_id_fk" FOREIGN KEY ("uploaded_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notice_documents" ADD CONSTRAINT "notice_documents_notice_id_notices_id_fk" FOREIGN KEY ("notice_id") REFERENCES "public"."notices"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notice_documents" ADD CONSTRAINT "notice_documents_document_id_documents_id_fk" FOREIGN KEY ("document_id") REFERENCES "public"."documents"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "expert_certifications" ADD CONSTRAINT "expert_certifications_expert_id_experts_id_fk" FOREIGN KEY ("expert_id") REFERENCES "public"."experts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "expert_certifications" ADD CONSTRAINT "expert_certifications_certificate_term_id_terms_id_fk" FOREIGN KEY ("certificate_term_id") REFERENCES "public"."terms"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "expert_certifications" ADD CONSTRAINT "expert_certifications_issuer_term_id_terms_id_fk" FOREIGN KEY ("issuer_term_id") REFERENCES "public"."terms"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "expert_educations" ADD CONSTRAINT "expert_educations_expert_id_experts_id_fk" FOREIGN KEY ("expert_id") REFERENCES "public"."experts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "expert_educations" ADD CONSTRAINT "expert_educations_institution_term_id_terms_id_fk" FOREIGN KEY ("institution_term_id") REFERENCES "public"."terms"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "expert_experiences" ADD CONSTRAINT "expert_experiences_expert_id_experts_id_fk" FOREIGN KEY ("expert_id") REFERENCES "public"."experts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "expert_experiences" ADD CONSTRAINT "expert_experiences_organization_term_id_terms_id_fk" FOREIGN KEY ("organization_term_id") REFERENCES "public"."terms"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "expert_experiences" ADD CONSTRAINT "expert_experiences_job_term_id_terms_id_fk" FOREIGN KEY ("job_term_id") REFERENCES "public"."terms"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "expert_experiences" ADD CONSTRAINT "expert_experiences_region_term_id_terms_id_fk" FOREIGN KEY ("region_term_id") REFERENCES "public"."terms"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "expert_languages" ADD CONSTRAINT "expert_languages_expert_id_experts_id_fk" FOREIGN KEY ("expert_id") REFERENCES "public"."experts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "expert_languages" ADD CONSTRAINT "expert_languages_language_term_id_terms_id_fk" FOREIGN KEY ("language_term_id") REFERENCES "public"."terms"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "expert_organizations" ADD CONSTRAINT "expert_organizations_expert_id_experts_id_fk" FOREIGN KEY ("expert_id") REFERENCES "public"."experts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "expert_organizations" ADD CONSTRAINT "expert_organizations_organization_term_id_terms_id_fk" FOREIGN KEY ("organization_term_id") REFERENCES "public"."terms"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "expert_term_links" ADD CONSTRAINT "expert_term_links_expert_id_experts_id_fk" FOREIGN KEY ("expert_id") REFERENCES "public"."experts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "expert_term_links" ADD CONSTRAINT "expert_term_links_term_id_terms_id_fk" FOREIGN KEY ("term_id") REFERENCES "public"."terms"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "expert_type_links" ADD CONSTRAINT "expert_type_links_expert_id_experts_id_fk" FOREIGN KEY ("expert_id") REFERENCES "public"."experts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "expert_type_links" ADD CONSTRAINT "expert_type_links_type_slug_expert_types_slug_fk" FOREIGN KEY ("type_slug") REFERENCES "public"."expert_types"("slug") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "expert_types" ADD CONSTRAINT "expert_types_parent_slug_expert_types_slug_fk" FOREIGN KEY ("parent_slug") REFERENCES "public"."expert_types"("slug") ON DELETE restrict ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "experts" ADD CONSTRAINT "experts_category_id_expert_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."expert_categories"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "experts" ADD CONSTRAINT "experts_added_by_user_id_users_id_fk" FOREIGN KEY ("added_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "terms" ADD CONSTRAINT "terms_role_slug_expert_types_slug_fk" FOREIGN KEY ("role_slug") REFERENCES "public"."expert_types"("slug") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "backfill_partitions" ADD CONSTRAINT "backfill_partitions_parent_id_backfill_partitions_id_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."backfill_partitions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project_documents" ADD CONSTRAINT "project_documents_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project_team_leads" ADD CONSTRAINT "project_team_leads_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project_team_leads" ADD CONSTRAINT "project_team_leads_team_lead_slug_team_leads_slug_fk" FOREIGN KEY ("team_lead_slug") REFERENCES "public"."team_leads"("slug") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "chunks" ADD CONSTRAINT "chunks_notice_id_notices_id_fk" FOREIGN KEY ("notice_id") REFERENCES "public"."notices"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "chunks" ADD CONSTRAINT "chunks_document_id_documents_id_fk" FOREIGN KEY ("document_id") REFERENCES "public"."documents"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "chunks" ADD CONSTRAINT "chunks_owner_organization_id_organizations_id_fk" FOREIGN KEY ("owner_organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "indexed_sources" ADD CONSTRAINT "indexed_sources_notice_id_notices_id_fk" FOREIGN KEY ("notice_id") REFERENCES "public"."notices"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "indexed_sources" ADD CONSTRAINT "indexed_sources_document_id_documents_id_fk" FOREIGN KEY ("document_id") REFERENCES "public"."documents"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "similar_awards" ADD CONSTRAINT "similar_awards_notice_id_notices_id_fk" FOREIGN KEY ("notice_id") REFERENCES "public"."notices"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "similar_awards" ADD CONSTRAINT "similar_awards_award_notice_id_notices_id_fk" FOREIGN KEY ("award_notice_id") REFERENCES "public"."notices"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "console_role_members_user_idx" ON "console_role_members" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "organization_members_user_idx" ON "organization_members" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "organizations_status_created_idx" ON "organizations" USING btree ("status","created_at" DESC NULLS FIRST);--> statement-breakpoint
CREATE INDEX "organizations_slug_idx" ON "organizations" USING btree ("slug") WHERE "organizations"."slug" is not null;--> statement-breakpoint
CREATE INDEX "users_email_lower_idx" ON "users" USING btree (lower("email"));--> statement-breakpoint
CREATE INDEX "notifications_user_created_idx" ON "notifications" USING btree ("user_id","created_at" DESC NULLS FIRST,"id" DESC NULLS FIRST);--> statement-breakpoint
CREATE INDEX "notifications_user_unread_idx" ON "notifications" USING btree ("user_id","created_at" DESC NULLS FIRST) WHERE "notifications"."read_at" is null;--> statement-breakpoint
CREATE INDEX "notifications_organization_idx" ON "notifications" USING btree ("organization_id") WHERE "notifications"."organization_id" is not null;--> statement-breakpoint
CREATE INDEX "saved_searches_user_idx" ON "saved_searches" USING btree ("user_id","created_at" DESC NULLS FIRST);--> statement-breakpoint
CREATE INDEX "saved_searches_organization_idx" ON "saved_searches" USING btree ("organization_id");--> statement-breakpoint
CREATE INDEX "saved_searches_alerting_idx" ON "saved_searches" USING btree ("frequency","last_notified_at") WHERE "saved_searches"."frequency" <> 'off';--> statement-breakpoint
CREATE INDEX "audit_log_created_idx" ON "audit_log" USING btree ("created_at" DESC NULLS FIRST);--> statement-breakpoint
CREATE INDEX "audit_log_target_idx" ON "audit_log" USING btree ("target_type","target_id");--> statement-breakpoint
CREATE INDEX "audit_log_actor_idx" ON "audit_log" USING btree ("actor_user_id","created_at" DESC NULLS FIRST);--> statement-breakpoint
CREATE INDEX "award_bidders_name_key_idx" ON "award_bidders" USING btree ("name_key");--> statement-breakpoint
CREATE INDEX "contract_awards_award_date_idx" ON "contract_awards" USING btree ("award_date" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "contract_awards_supplier_name_key_idx" ON "contract_awards" USING btree ("supplier_name_key");--> statement-breakpoint
CREATE INDEX "contract_awards_supplier_country_idx" ON "contract_awards" USING btree ("supplier_country");--> statement-breakpoint
CREATE INDEX "contract_awards_parser_version_idx" ON "contract_awards" USING btree ("parser_version");--> statement-breakpoint
CREATE INDEX "chat_conversations_user_last_message_idx" ON "chat_conversations" USING btree ("user_id","last_message_at" DESC NULLS FIRST);--> statement-breakpoint
CREATE INDEX "chat_conversations_organization_idx" ON "chat_conversations" USING btree ("organization_id");--> statement-breakpoint
CREATE INDEX "chat_conversations_notice_idx" ON "chat_conversations" USING btree ("notice_id") WHERE "chat_conversations"."notice_id" is not null;--> statement-breakpoint
CREATE INDEX "chat_messages_conversation_created_idx" ON "chat_messages" USING btree ("conversation_id","created_at" DESC NULLS FIRST,"id" DESC NULLS FIRST);--> statement-breakpoint
CREATE INDEX "evaluation_criteria_notice_idx" ON "evaluation_criteria" USING btree ("notice_id","ordinal");--> statement-breakpoint
CREATE INDEX "evaluation_criteria_run_idx" ON "evaluation_criteria" USING btree ("run_id");--> statement-breakpoint
CREATE INDEX "evaluation_criteria_owner_idx" ON "evaluation_criteria" USING btree ("owner_organization_id") WHERE "evaluation_criteria"."owner_organization_id" is not null;--> statement-breakpoint
CREATE INDEX "evaluation_criteria_source_document_idx" ON "evaluation_criteria" USING btree ("source_document_id") WHERE "evaluation_criteria"."source_document_id" is not null;--> statement-breakpoint
CREATE INDEX "expert_positions_notice_idx" ON "expert_positions" USING btree ("notice_id");--> statement-breakpoint
CREATE INDEX "expert_positions_role_idx" ON "expert_positions" USING btree ("role_slug");--> statement-breakpoint
CREATE INDEX "expert_positions_run_idx" ON "expert_positions" USING btree ("run_id");--> statement-breakpoint
CREATE INDEX "expert_positions_owner_idx" ON "expert_positions" USING btree ("owner_organization_id") WHERE "expert_positions"."owner_organization_id" is not null;--> statement-breakpoint
CREATE INDEX "expert_positions_source_document_idx" ON "expert_positions" USING btree ("source_document_id") WHERE "expert_positions"."source_document_id" is not null;--> statement-breakpoint
CREATE INDEX "notice_summaries_review_pending_idx" ON "notice_summaries" USING btree ("updated_at") WHERE "notice_summaries"."review_status" = 'pending';--> statement-breakpoint
CREATE INDEX "notice_summaries_run_idx" ON "notice_summaries" USING btree ("run_id");--> statement-breakpoint
CREATE INDEX "required_documents_notice_idx" ON "required_documents" USING btree ("notice_id","ordinal");--> statement-breakpoint
CREATE INDEX "required_documents_run_idx" ON "required_documents" USING btree ("run_id");--> statement-breakpoint
CREATE INDEX "required_documents_owner_idx" ON "required_documents" USING btree ("owner_organization_id") WHERE "required_documents"."owner_organization_id" is not null;--> statement-breakpoint
CREATE INDEX "required_documents_source_document_idx" ON "required_documents" USING btree ("source_document_id") WHERE "required_documents"."source_document_id" is not null;--> statement-breakpoint
CREATE INDEX "requirements_notice_key_idx" ON "requirements" USING btree ("notice_id","key");--> statement-breakpoint
CREATE INDEX "requirements_key_idx" ON "requirements" USING btree ("key");--> statement-breakpoint
CREATE INDEX "requirements_review_pending_idx" ON "requirements" USING btree ("created_at") WHERE "requirements"."review_status" = 'pending';--> statement-breakpoint
CREATE INDEX "requirements_run_idx" ON "requirements" USING btree ("run_id");--> statement-breakpoint
CREATE INDEX "requirements_owner_idx" ON "requirements" USING btree ("owner_organization_id") WHERE "requirements"."owner_organization_id" is not null;--> statement-breakpoint
CREATE INDEX "requirements_source_document_idx" ON "requirements" USING btree ("source_document_id") WHERE "requirements"."source_document_id" is not null;--> statement-breakpoint
CREATE INDEX "extraction_runs_notice_created_idx" ON "extraction_runs" USING btree ("notice_id","created_at" DESC NULLS FIRST);--> statement-breakpoint
CREATE INDEX "extraction_runs_created_idx" ON "extraction_runs" USING btree ("created_at" DESC NULLS FIRST);--> statement-breakpoint
CREATE INDEX "extraction_runs_document_idx" ON "extraction_runs" USING btree ("document_id") WHERE "extraction_runs"."document_id" is not null;--> statement-breakpoint
CREATE INDEX "extraction_runs_owner_idx" ON "extraction_runs" USING btree ("owner_organization_id") WHERE "extraction_runs"."owner_organization_id" is not null;--> statement-breakpoint
CREATE INDEX "extraction_runs_running_idx" ON "extraction_runs" USING btree ("created_at") WHERE "extraction_runs"."status" = 'running';--> statement-breakpoint
CREATE INDEX "compliance_scores_organization_score_idx" ON "compliance_scores" USING btree ("organization_id","score" DESC NULLS FIRST);--> statement-breakpoint
CREATE INDEX "compliance_scores_notice_idx" ON "compliance_scores" USING btree ("notice_id");--> statement-breakpoint
CREATE INDEX "declarations_requirement_idx" ON "declarations" USING btree ("requirement_id");--> statement-breakpoint
CREATE INDEX "match_scores_organization_score_idx" ON "match_scores" USING btree ("organization_id","score" DESC NULLS FIRST);--> statement-breakpoint
CREATE INDEX "match_scores_notice_idx" ON "match_scores" USING btree ("notice_id");--> statement-breakpoint
CREATE INDEX "document_spans_document_page_idx" ON "document_spans" USING btree ("document_id","page");--> statement-breakpoint
CREATE INDEX "document_spans_document_ordinal_idx" ON "document_spans" USING btree ("document_id","ordinal");--> statement-breakpoint
CREATE UNIQUE INDEX "documents_mirrored_url_hash_key" ON "documents" USING btree ("url_hash") WHERE "documents"."owner_organization_id" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "documents_uploaded_url_hash_key" ON "documents" USING btree ("owner_organization_id","url_hash") WHERE "documents"."owner_organization_id" is not null;--> statement-breakpoint
CREATE INDEX "documents_harvest_queue_idx" ON "documents" USING btree ("next_attempt_at" NULLS FIRST) WHERE "documents"."origin" = 'mirrored' and "documents"."status" in ('pending', 'access_denied', 'unreachable');--> statement-breakpoint
CREATE INDEX "documents_sha256_idx" ON "documents" USING btree ("sha256");--> statement-breakpoint
CREATE INDEX "documents_owner_organization_idx" ON "documents" USING btree ("owner_organization_id");--> statement-breakpoint
CREATE INDEX "documents_created_at_idx" ON "documents" USING btree ("created_at" DESC NULLS FIRST);--> statement-breakpoint
CREATE INDEX "notice_documents_document_idx" ON "notice_documents" USING btree ("document_id");--> statement-breakpoint
CREATE INDEX "expert_certifications_expert_idx" ON "expert_certifications" USING btree ("expert_id","ordinal");--> statement-breakpoint
CREATE INDEX "expert_certifications_certificate_idx" ON "expert_certifications" USING btree ("certificate_term_id");--> statement-breakpoint
CREATE INDEX "expert_certifications_issuer_idx" ON "expert_certifications" USING btree ("issuer_term_id");--> statement-breakpoint
CREATE INDEX "expert_educations_expert_idx" ON "expert_educations" USING btree ("expert_id","ordinal");--> statement-breakpoint
CREATE INDEX "expert_educations_institution_idx" ON "expert_educations" USING btree ("institution_term_id");--> statement-breakpoint
CREATE INDEX "expert_educations_degree_idx" ON "expert_educations" USING btree ("degree");--> statement-breakpoint
CREATE INDEX "expert_experiences_expert_idx" ON "expert_experiences" USING btree ("expert_id","ordinal");--> statement-breakpoint
CREATE INDEX "expert_experiences_organization_idx" ON "expert_experiences" USING btree ("organization_term_id");--> statement-breakpoint
CREATE INDEX "expert_experiences_job_idx" ON "expert_experiences" USING btree ("job_term_id");--> statement-breakpoint
CREATE INDEX "expert_experiences_region_idx" ON "expert_experiences" USING btree ("region_term_id");--> statement-breakpoint
CREATE INDEX "expert_languages_language_level_idx" ON "expert_languages" USING btree ("language_term_id","level");--> statement-breakpoint
CREATE INDEX "expert_organizations_expert_idx" ON "expert_organizations" USING btree ("expert_id","ordinal");--> statement-breakpoint
CREATE INDEX "expert_organizations_organization_idx" ON "expert_organizations" USING btree ("organization_term_id");--> statement-breakpoint
CREATE INDEX "expert_term_links_term_idx" ON "expert_term_links" USING btree ("term_id");--> statement-breakpoint
CREATE INDEX "expert_type_links_type_idx" ON "expert_type_links" USING btree ("type_slug");--> statement-breakpoint
CREATE INDEX "expert_types_parent_position_idx" ON "expert_types" USING btree ("parent_slug","position");--> statement-breakpoint
CREATE UNIQUE INDEX "experts_linkedin_url_key" ON "experts" USING btree ("linkedin_url") WHERE "experts"."linkedin_url" is not null;--> statement-breakpoint
CREATE INDEX "experts_category_idx" ON "experts" USING btree ("category_id");--> statement-breakpoint
CREATE INDEX "experts_full_name_trgm_idx" ON "experts" USING gin ("full_name" gin_trgm_ops);--> statement-breakpoint
CREATE INDEX "terms_name_trgm_idx" ON "terms" USING gin ("name" gin_trgm_ops);--> statement-breakpoint
CREATE INDEX "terms_role_idx" ON "terms" USING btree ("role_slug") WHERE "terms"."role_slug" is not null;--> statement-breakpoint
CREATE INDEX "backfill_partitions_status_kind_idx" ON "backfill_partitions" USING btree ("status","kind");--> statement-breakpoint
CREATE INDEX "backfill_partitions_parent_idx" ON "backfill_partitions" USING btree ("parent_id");--> statement-breakpoint
CREATE INDEX "sync_runs_source_started_idx" ON "sync_runs" USING btree ("source","started_at" DESC NULLS FIRST);--> statement-breakpoint
CREATE INDEX "sync_runs_started_idx" ON "sync_runs" USING btree ("started_at" DESC NULLS FIRST);--> statement-breakpoint
CREATE INDEX "team_leads_name_idx" ON "team_leads" USING btree ("name");--> statement-breakpoint
CREATE INDEX "project_documents_project_date_idx" ON "project_documents" USING btree ("project_id","doc_date" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "project_documents_doc_type_idx" ON "project_documents" USING btree ("doc_type");--> statement-breakpoint
CREATE INDEX "project_team_leads_team_lead_idx" ON "project_team_leads" USING btree ("team_lead_slug");--> statement-breakpoint
CREATE INDEX "projects_fetched_at_idx" ON "projects" USING btree ("fetched_at");--> statement-breakpoint
CREATE INDEX "projects_retry_due_idx" ON "projects" USING btree ("next_retry_at") WHERE "projects"."error_count" > 0;--> statement-breakpoint
CREATE INDEX "projects_country_idx" ON "projects" USING btree ("country");--> statement-breakpoint
CREATE INDEX "answer_cache_embedding_hnsw_idx" ON "answer_cache" USING hnsw ("embedding" vector_cosine_ops) WITH (m=16,ef_construction=64);--> statement-breakpoint
CREATE INDEX "answer_cache_expires_at_idx" ON "answer_cache" USING btree ("expires_at");--> statement-breakpoint
CREATE INDEX "chunks_embedding_hnsw_idx" ON "chunks" USING hnsw ("embedding" vector_cosine_ops) WITH (m=16,ef_construction=64);--> statement-breakpoint
CREATE INDEX "chunks_award_embedding_hnsw_idx" ON "chunks" USING hnsw ("embedding" vector_cosine_ops) WITH (m=16,ef_construction=64) WHERE "chunks"."is_award";--> statement-breakpoint
CREATE INDEX "chunks_search_vector_idx" ON "chunks" USING gin ("search_vector");--> statement-breakpoint
CREATE INDEX "chunks_notice_idx" ON "chunks" USING btree ("notice_id","ordinal");--> statement-breakpoint
CREATE INDEX "chunks_document_idx" ON "chunks" USING btree ("document_id","ordinal");--> statement-breakpoint
CREATE INDEX "chunks_owner_idx" ON "chunks" USING btree ("owner_organization_id") WHERE "chunks"."owner_organization_id" is not null;--> statement-breakpoint
CREATE INDEX "indexed_sources_kind_status_idx" ON "indexed_sources" USING btree ("kind","status");--> statement-breakpoint
CREATE INDEX "indexed_sources_indexed_at_idx" ON "indexed_sources" USING btree ("indexed_at" DESC NULLS FIRST);--> statement-breakpoint
CREATE INDEX "indexed_sources_notice_idx" ON "indexed_sources" USING btree ("notice_id") WHERE "indexed_sources"."notice_id" is not null;--> statement-breakpoint
CREATE INDEX "indexed_sources_document_idx" ON "indexed_sources" USING btree ("document_id") WHERE "indexed_sources"."document_id" is not null;--> statement-breakpoint
CREATE INDEX "similar_awards_notice_score_idx" ON "similar_awards" USING btree ("notice_id","score" DESC NULLS FIRST);--> statement-breakpoint
CREATE INDEX "similar_awards_award_notice_idx" ON "similar_awards" USING btree ("award_notice_id");--> statement-breakpoint
CREATE INDEX "notices_source_idx" ON "notices" USING btree ("source");--> statement-breakpoint
CREATE INDEX "notices_notice_date_idx" ON "notices" USING btree ("notice_date" DESC NULLS LAST,"id" DESC NULLS FIRST);--> statement-breakpoint
CREATE INDEX "notices_deadline_at_idx" ON "notices" USING btree ("deadline_at");--> statement-breakpoint
CREATE INDEX "notices_country_idx" ON "notices" USING btree ("country");--> statement-breakpoint
CREATE INDEX "notices_country_upper_idx" ON "notices" USING btree (upper("country"));--> statement-breakpoint
CREATE INDEX "notices_countries_gin_idx" ON "notices" USING gin ("countries");--> statement-breakpoint
CREATE INDEX "notices_category_idx" ON "notices" USING btree ("category","notice_date" DESC NULLS LAST,"id" DESC NULLS FIRST);--> statement-breakpoint
CREATE INDEX "notices_subcategory_idx" ON "notices" USING btree ("subcategory","notice_date" DESC NULLS LAST,"id" DESC NULLS FIRST);--> statement-breakpoint
CREATE INDEX "notices_consulting_audience_idx" ON "notices" USING btree ("consulting_audience");--> statement-breakpoint
CREATE INDEX "notices_procurement_method_idx" ON "notices" USING btree ("procurement_method_code");--> statement-breakpoint
CREATE INDEX "notices_notice_type_idx" ON "notices" USING btree ("notice_type");--> statement-breakpoint
CREATE INDEX "notices_project_id_idx" ON "notices" USING btree ("project_id");--> statement-breakpoint
CREATE INDEX "notices_last_synced_at_idx" ON "notices" USING btree ("last_synced_at" DESC NULLS FIRST);--> statement-breakpoint
CREATE INDEX "notices_search_vector_idx" ON "notices" USING gin ("search_vector");--> statement-breakpoint
CREATE INDEX "notices_title_trgm_idx" ON "notices" USING gin ("title" gin_trgm_ops);--> statement-breakpoint
CREATE INDEX "notices_open_opportunity_idx" ON "notices" USING btree ("deadline_at") WHERE "notices"."notice_type" in ('Request for Expression of Interest', 'Invitation for Bids');