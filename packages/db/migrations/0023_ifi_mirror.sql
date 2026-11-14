CREATE TABLE "mirror_discrepancies" (
	"entity" text NOT NULL,
	"entity_id" text NOT NULL,
	"field" text NOT NULL,
	"local_value" text,
	"feed_value" text,
	"seq" numeric(20, 0),
	"first_seen_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_seen_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "mirror_discrepancies_entity_entity_id_field_pk" PRIMARY KEY("entity","entity_id","field")
);
--> statement-breakpoint
CREATE TABLE "mirror_state" (
	"id" text PRIMARY KEY NOT NULL,
	"cursor" text,
	"cursor_mode" text,
	"applied_seq" numeric(20, 0),
	"announced_seq" numeric(20, 0),
	"announced_at" timestamp with time zone,
	"caught_up_at" timestamp with time zone,
	"seeded_at" timestamp with time zone,
	"seed_phase" text,
	"seed_list_cursor" text,
	"seed_head_cursor" text,
	"seed_head_seq" numeric(20, 0),
	"seed_since" timestamp with time zone,
	"seed_started_at" timestamp with time zone,
	"last_run_at" timestamp with time zone,
	"last_run_status" text,
	"last_run_duration_ms" integer,
	"last_run_events" integer,
	"last_run_applied" integer,
	"last_run_compared" integer,
	"last_run_discrepancies" integer,
	"last_run_error" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "mirror_state_cursor_mode" CHECK ("mirror_state"."cursor_mode" is null or "mirror_state"."cursor_mode" in ('shadow', 'write')),
	CONSTRAINT "mirror_state_last_run_status" CHECK ("mirror_state"."last_run_status" is null or "mirror_state"."last_run_status" in ('caught_up', 'partial', 'failed')),
	CONSTRAINT "mirror_state_seed_phase" CHECK ("mirror_state"."seed_phase" is null or "mirror_state"."seed_phase" in ('notices', 'projects', 'awards', 'fx_rates', 'sanctions'))
);
--> statement-breakpoint
ALTER TABLE "documents" ADD COLUMN "ifi_id" uuid;--> statement-breakpoint
ALTER TABLE "notices" ADD COLUMN "upstream_deleted_at" timestamp with time zone;--> statement-breakpoint
CREATE INDEX "mirror_discrepancies_last_seen_idx" ON "mirror_discrepancies" USING btree ("last_seen_at" DESC NULLS LAST);--> statement-breakpoint
CREATE UNIQUE INDEX "documents_ifi_id_key" ON "documents" USING btree ("ifi_id");--> statement-breakpoint
ALTER TABLE "documents" ADD CONSTRAINT "documents_ifi_id_public" CHECK ("documents"."ifi_id" is null or "documents"."owner_organization_id" is null);