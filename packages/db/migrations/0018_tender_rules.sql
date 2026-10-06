CREATE TABLE "notice_tender_rules" (
	"notice_id" text PRIMARY KEY NOT NULL,
	"selection_method" text,
	"submission_languages" text[] DEFAULT '{}'::text[] NOT NULL,
	"jv_allowed" boolean,
	"jv_evaluation" text,
	"subconsultant_experience_counted" boolean,
	"one_eoi_per_firm" boolean,
	"key_experts_evaluated_at_shortlist" boolean,
	"ambiguity_flags" text[] DEFAULT '{}'::text[] NOT NULL,
	"evidence_quotes" text[] DEFAULT '{}'::text[] NOT NULL,
	"run_id" uuid,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "notice_tender_rules_jv_evaluation" CHECK ("notice_tender_rules"."jv_evaluation" is null or "notice_tender_rules"."jv_evaluation" in ('combined', 'each_member', 'lead_only'))
);
--> statement-breakpoint
ALTER TABLE "requirements" ADD COLUMN "tier" text;--> statement-breakpoint
ALTER TABLE "requirements" ADD COLUMN "ambiguity_flags" text[] DEFAULT '{}'::text[] NOT NULL;--> statement-breakpoint
ALTER TABLE "notice_tender_rules" ADD CONSTRAINT "notice_tender_rules_notice_id_notices_id_fk" FOREIGN KEY ("notice_id") REFERENCES "public"."notices"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notice_tender_rules" ADD CONSTRAINT "notice_tender_rules_run_id_extraction_runs_id_fk" FOREIGN KEY ("run_id") REFERENCES "public"."extraction_runs"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "notice_tender_rules_run_idx" ON "notice_tender_rules" USING btree ("run_id");--> statement-breakpoint
ALTER TABLE "requirements" ADD CONSTRAINT "requirements_tier" CHECK ("requirements"."tier" is null or "requirements"."tier" in ('gate', 'minimum', 'graded', 'strategic'));