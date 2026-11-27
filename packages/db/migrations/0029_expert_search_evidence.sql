ALTER TYPE "public"."ai_feature" ADD VALUE 'expert_evidence' BEFORE 'other';--> statement-breakpoint
CREATE TABLE "expert_search_evidence" (
	"search_id" uuid NOT NULL,
	"position_id" text NOT NULL,
	"expert_id" uuid NOT NULL,
	"requirements_key" text NOT NULL,
	"items" jsonb NOT NULL,
	"model" text NOT NULL,
	"prompt_version" text NOT NULL,
	"checked_at" timestamp with time zone NOT NULL,
	CONSTRAINT "expert_search_evidence_search_id_position_id_expert_id_pk" PRIMARY KEY("search_id","position_id","expert_id"),
	CONSTRAINT "expert_search_evidence_position_id" CHECK ("expert_search_evidence"."position_id" ~ '^p[0-9]{1,4}$')
);
--> statement-breakpoint
ALTER TABLE "expert_search_evidence" ADD CONSTRAINT "expert_search_evidence_search_id_expert_searches_id_fk" FOREIGN KEY ("search_id") REFERENCES "public"."expert_searches"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "expert_search_evidence" ADD CONSTRAINT "expert_search_evidence_expert_id_experts_id_fk" FOREIGN KEY ("expert_id") REFERENCES "public"."experts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "expert_search_evidence_expert_idx" ON "expert_search_evidence" USING btree ("expert_id");