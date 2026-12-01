CREATE TABLE "notice_estimates" (
	"notice_id" text PRIMARY KEY NOT NULL,
	"amount" numeric(18, 2) NOT NULL,
	"currency" varchar(3) NOT NULL,
	"fetched_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "notice_radars" (
	"notice_id" text PRIMARY KEY NOT NULL,
	"project_id" text,
	"results" jsonb NOT NULL,
	"top_severity" text,
	"rules_version" integer NOT NULL,
	"computed_at" timestamp with time zone NOT NULL,
	CONSTRAINT "notice_radars_top_severity" CHECK ("notice_radars"."top_severity" is null or "notice_radars"."top_severity" in ('high', 'medium', 'low', 'info'))
);
--> statement-breakpoint
CREATE TABLE "panel_cases" (
	"id" text PRIMARY KEY NOT NULL,
	"title" text NOT NULL,
	"country" text,
	"year" integer,
	"stage" text,
	"url" text NOT NULL,
	"project_ids" text[] DEFAULT '{}'::text[] NOT NULL,
	"fetched_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "project_isr_reports" (
	"document_id" text PRIMARY KEY NOT NULL,
	"project_id" text NOT NULL,
	"status" text NOT NULL,
	"report" jsonb,
	"archived_on" date,
	"error" text,
	"parser_version" integer NOT NULL,
	"fetched_at" timestamp with time zone NOT NULL,
	CONSTRAINT "project_isr_reports_status" CHECK ("project_isr_reports"."status" in ('parsed', 'failed', 'not_isr'))
);
--> statement-breakpoint
CREATE TABLE "project_radars" (
	"project_id" text PRIMARY KEY NOT NULL,
	"results" jsonb NOT NULL,
	"sources" jsonb NOT NULL,
	"rules_version" integer NOT NULL,
	"computed_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "notice_estimates" ADD CONSTRAINT "notice_estimates_notice_id_notices_id_fk" FOREIGN KEY ("notice_id") REFERENCES "public"."notices"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notice_radars" ADD CONSTRAINT "notice_radars_notice_id_notices_id_fk" FOREIGN KEY ("notice_id") REFERENCES "public"."notices"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project_isr_reports" ADD CONSTRAINT "project_isr_reports_document_id_project_documents_id_fk" FOREIGN KEY ("document_id") REFERENCES "public"."project_documents"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "notice_radars_project_idx" ON "notice_radars" USING btree ("project_id");--> statement-breakpoint
CREATE INDEX "project_isr_reports_project_idx" ON "project_isr_reports" USING btree ("project_id");