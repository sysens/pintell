CREATE TABLE "expert_searches" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" text NOT NULL,
	"document_id" uuid NOT NULL,
	"created_by_user_id" text,
	"title" text NOT NULL,
	"read_at" timestamp with time zone,
	"failure_code" text,
	"positions" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"model" text,
	"input_tokens" integer DEFAULT 0 NOT NULL,
	"output_tokens" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "expert_searches_document_key" UNIQUE("document_id"),
	CONSTRAINT "expert_searches_tokens_non_negative" CHECK ("expert_searches"."input_tokens" >= 0 and "expert_searches"."output_tokens" >= 0)
);
--> statement-breakpoint
ALTER TABLE "experts" ADD COLUMN "source" text;--> statement-breakpoint
ALTER TABLE "experts" ADD COLUMN "source_ref" text;--> statement-breakpoint
ALTER TABLE "expert_searches" ADD CONSTRAINT "expert_searches_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "expert_searches" ADD CONSTRAINT "expert_searches_document_id_documents_id_fk" FOREIGN KEY ("document_id") REFERENCES "public"."documents"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "expert_searches" ADD CONSTRAINT "expert_searches_created_by_user_id_users_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "expert_searches_organization_idx" ON "expert_searches" USING btree ("organization_id","created_at" DESC NULLS FIRST);--> statement-breakpoint
CREATE UNIQUE INDEX "experts_source_ref_key" ON "experts" USING btree ("source","source_ref") WHERE "experts"."source" is not null;--> statement-breakpoint
ALTER TABLE "experts" ADD CONSTRAINT "experts_source_with_ref" CHECK (("experts"."source" is null) = ("experts"."source_ref" is null));