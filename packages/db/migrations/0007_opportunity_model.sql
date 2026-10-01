CREATE TYPE "public"."budget_type" AS ENUM('estimated', 'maximum');--> statement-breakpoint
CREATE TYPE "public"."opportunity_kind" AS ENUM('current', 'upcoming', 'potential');--> statement-breakpoint
CREATE TYPE "public"."sector" AS ENUM('agriculture', 'education', 'energy', 'environment', 'finance', 'health', 'social_protection', 'industry_trade', 'ict', 'public_administration', 'transport', 'water_urban', 'multisector');--> statement-breakpoint
ALTER TYPE "public"."document_kind" ADD VALUE 'notice' BEFORE 'tor';--> statement-breakpoint
ALTER TYPE "public"."document_kind" ADD VALUE 'rfp_section' BEFORE 'bidding';--> statement-breakpoint
ALTER TYPE "public"."document_kind" ADD VALUE 'proposal_template' BEFORE 'bidding';--> statement-breakpoint
ALTER TYPE "public"."document_kind" ADD VALUE 'reference_link' BEFORE 'other';--> statement-breakpoint
ALTER TYPE "public"."document_origin" ADD VALUE 'captured';--> statement-breakpoint
ALTER TABLE "documents" ADD COLUMN "source_key" text;--> statement-breakpoint
ALTER TABLE "documents" ADD COLUMN "source_version" text;--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN "source" "notice_source" DEFAULT 'worldbank' NOT NULL;--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN "description" text;--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN "sector_keys" "sector"[] DEFAULT '{}'::sector[] NOT NULL;--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN "contact_email" text;--> statement-breakpoint
ALTER TABLE "notices" ADD COLUMN "budget_type" "budget_type";--> statement-breakpoint
ALTER TABLE "notices" ADD COLUMN "opportunity_kind" "opportunity_kind" DEFAULT 'current' NOT NULL;--> statement-breakpoint
ALTER TABLE "notices" ADD COLUMN "sectors" "sector"[] DEFAULT '{}'::sector[] NOT NULL;--> statement-breakpoint
ALTER TABLE "notices" ADD COLUMN "sector_labels" text[] DEFAULT '{}'::text[] NOT NULL;--> statement-breakpoint
ALTER TABLE "notices" ADD COLUMN "opportunity" jsonb;--> statement-breakpoint
CREATE UNIQUE INDEX "documents_source_key_key" ON "documents" USING btree ("source_key");--> statement-breakpoint
CREATE INDEX "notices_opportunity_kind_idx" ON "notices" USING btree ("opportunity_kind");--> statement-breakpoint
CREATE INDEX "notices_sectors_gin_idx" ON "notices" USING gin ("sectors");--> statement-breakpoint
ALTER TABLE "documents" ADD CONSTRAINT "documents_source_key_iff_captured" CHECK (("documents"."source_key" is null) = ("documents"."origin" in ('mirrored', 'uploaded')));