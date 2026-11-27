CREATE TYPE "public"."document_text_source" AS ENUM('extracted', 'transcribed');--> statement-breakpoint
ALTER TYPE "public"."ai_feature" ADD VALUE 'transcription' BEFORE 'chat';--> statement-breakpoint
ALTER TABLE "document_texts" ADD COLUMN "source" "document_text_source" DEFAULT 'extracted' NOT NULL;--> statement-breakpoint
ALTER TABLE "document_texts" ADD COLUMN "transcription" jsonb;--> statement-breakpoint
ALTER TABLE "document_texts" ADD CONSTRAINT "document_texts_transcription_iff_transcribed" CHECK (("document_texts"."source" = 'transcribed') = ("document_texts"."transcription" is not null));