ALTER TYPE "public"."ai_feature" ADD VALUE 'expert_lookup' BEFORE 'other';--> statement-breakpoint
CREATE TABLE "expert_lookups" (
	"expert_id" uuid PRIMARY KEY NOT NULL,
	"organization_id" text,
	"requested_by_user_id" text,
	"positions" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"project" jsonb,
	"work_email" jsonb,
	"personal_email" jsonb,
	"cost_micro" integer DEFAULT 0 NOT NULL,
	"call_ids" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"checked_at" timestamp with time zone NOT NULL,
	CONSTRAINT "expert_lookups_cost_non_negative" CHECK ("expert_lookups"."cost_micro" >= 0)
);
--> statement-breakpoint
ALTER TABLE "expert_lookups" ADD CONSTRAINT "expert_lookups_expert_id_experts_id_fk" FOREIGN KEY ("expert_id") REFERENCES "public"."experts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "expert_lookups" ADD CONSTRAINT "expert_lookups_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "expert_lookups" ADD CONSTRAINT "expert_lookups_requested_by_user_id_users_id_fk" FOREIGN KEY ("requested_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "expert_lookups_organization_idx" ON "expert_lookups" USING btree ("organization_id","checked_at" DESC NULLS FIRST);