ALTER TABLE "notices" ADD COLUMN "content_changed_at" timestamp with time zone DEFAULT now() NOT NULL;--> statement-breakpoint
-- Rows written before the column existed have no recorded content change: the
-- first write is the best known one, not the moment this migration ran.
-- Backfilled before the index is built, so it is built once, not kept row by row.
UPDATE "notices" SET "content_changed_at" = "created_at";--> statement-breakpoint
CREATE INDEX "notices_content_changed_at_idx" ON "notices" USING btree ("content_changed_at");
