CREATE TABLE "radar_sweeps" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"started_at" timestamp with time zone NOT NULL,
	"queued" integer NOT NULL,
	"panel_refreshed" boolean NOT NULL
);
--> statement-breakpoint
CREATE INDEX "radar_sweeps_started_idx" ON "radar_sweeps" USING btree ("started_at" DESC NULLS FIRST);