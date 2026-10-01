ALTER TABLE "organizations" ADD COLUMN "last_active_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "deactivated_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "super_admin_revoked_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "notice_summaries" ADD COLUMN "review_note" text;--> statement-breakpoint
ALTER TABLE "requirement_keys" ADD COLUMN "active" boolean DEFAULT true NOT NULL;