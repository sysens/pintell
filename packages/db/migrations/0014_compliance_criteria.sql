CREATE TYPE "public"."extraction_run_purpose" AS ENUM('extraction', 'summary');--> statement-breakpoint
-- Values added by ALTER TYPE may not be used in this transaction; nothing below does.
ALTER TYPE "public"."extraction_run_status" ADD VALUE 'degraded' BEFORE 'failed';--> statement-breakpoint
ALTER TYPE "public"."grounding" ADD VALUE 'value_mismatch';--> statement-breakpoint
-- Rows written before criterion identities keep their own row id as one; the
-- worker re-keys their answers the first time a re-read replaces them.
ALTER TABLE "requirements" ADD COLUMN "criterion_id" text;--> statement-breakpoint
UPDATE "requirements" SET "criterion_id" = "id"::text;--> statement-breakpoint
ALTER TABLE "requirements" ALTER COLUMN "criterion_id" SET NOT NULL;--> statement-breakpoint
CREATE INDEX "requirements_criterion_idx" ON "requirements" USING btree ("criterion_id");--> statement-breakpoint
ALTER TABLE "extraction_runs" ADD COLUMN "purpose" "extraction_run_purpose" DEFAULT 'extraction' NOT NULL;--> statement-breakpoint
UPDATE "extraction_runs" SET "purpose" = 'summary' WHERE "stats"->>'purpose' = 'summary';--> statement-breakpoint
ALTER TABLE "compliance_scores" ADD COLUMN "self_declared" boolean DEFAULT false NOT NULL;--> statement-breakpoint
-- Declarations move from the row to the criterion: no more ON DELETE CASCADE
-- from requirements, so a re-read no longer deletes the vendor's answers.
ALTER TABLE "declarations" DROP CONSTRAINT "declarations_requirement_id_requirements_id_fk";
--> statement-breakpoint
DROP INDEX "declarations_requirement_idx";--> statement-breakpoint
ALTER TABLE "declarations" DROP CONSTRAINT "declarations_organization_id_requirement_id_pk";--> statement-breakpoint
ALTER TABLE "declarations" ALTER COLUMN "requirement_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "declarations" ADD COLUMN "notice_id" text;--> statement-breakpoint
ALTER TABLE "declarations" ADD COLUMN "criterion_id" text;--> statement-breakpoint
UPDATE "declarations" SET "notice_id" = "requirements"."notice_id", "criterion_id" = "requirements"."criterion_id" FROM "requirements" WHERE "requirements"."id" = "declarations"."requirement_id";--> statement-breakpoint
ALTER TABLE "declarations" ALTER COLUMN "notice_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "declarations" ALTER COLUMN "criterion_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "declarations" ADD CONSTRAINT "declarations_organization_id_criterion_id_pk" PRIMARY KEY("organization_id","criterion_id");--> statement-breakpoint
ALTER TABLE "declarations" ADD CONSTRAINT "declarations_notice_id_notices_id_fk" FOREIGN KEY ("notice_id") REFERENCES "public"."notices"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "declarations" ADD CONSTRAINT "declarations_requirement_id_requirements_id_fk" FOREIGN KEY ("requirement_id") REFERENCES "public"."requirements"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "declarations_notice_idx" ON "declarations" USING btree ("notice_id");--> statement-breakpoint
CREATE INDEX "declarations_criterion_idx" ON "declarations" USING btree ("criterion_id");--> statement-breakpoint
CREATE INDEX "declarations_requirement_idx" ON "declarations" USING btree ("requirement_id") WHERE "declarations"."requirement_id" is not null;
