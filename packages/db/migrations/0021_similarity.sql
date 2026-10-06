ALTER TYPE "public"."ai_feature" ADD VALUE 'similarity' BEFORE 'other';--> statement-breakpoint
CREATE TABLE "similarity_judgements" (
	"organization_id" text NOT NULL,
	"criterion_id" text NOT NULL,
	"record_fingerprint" text NOT NULL,
	"similar" boolean NOT NULL,
	"reason" text NOT NULL,
	"model" text,
	"prompt_version" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "similarity_judgements_organization_id_criterion_id_record_fingerprint_pk" PRIMARY KEY("organization_id","criterion_id","record_fingerprint")
);
--> statement-breakpoint
ALTER TABLE "similarity_judgements" ADD CONSTRAINT "similarity_judgements_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "similarity_judgements_organization_day_idx" ON "similarity_judgements" USING btree ("organization_id","created_at");