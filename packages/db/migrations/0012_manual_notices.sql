CREATE TYPE "public"."notice_provenance" AS ENUM('feed', 'manual');--> statement-breakpoint
-- `other` is a funder we do not sync; it may not be used inside this
-- transaction (the funder-name check below compares the column as text).
ALTER TYPE "public"."notice_source" ADD VALUE 'other';--> statement-breakpoint
ALTER TABLE "notices" ADD COLUMN "funder_name" text;--> statement-breakpoint
-- Every existing row came from a bank feed; the default says so.
ALTER TABLE "notices" ADD COLUMN "provenance" "notice_provenance" DEFAULT 'feed' NOT NULL;--> statement-breakpoint
ALTER TABLE "notices" ADD COLUMN "created_by_user_id" text;--> statement-breakpoint
ALTER TABLE "notices" ADD CONSTRAINT "notices_created_by_user_id_users_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "notices_manual_idx" ON "notices" USING btree ("created_at" DESC NULLS LAST) WHERE "notices"."provenance" = 'manual';--> statement-breakpoint
CREATE INDEX "notices_created_by_user_idx" ON "notices" USING btree ("created_by_user_id") WHERE "notices"."created_by_user_id" is not null;--> statement-breakpoint
ALTER TABLE "notices" ADD CONSTRAINT "notices_funder_name_requires_other" CHECK ("notices"."funder_name" is null or "notices"."source"::text = 'other');
