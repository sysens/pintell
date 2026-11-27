CREATE TYPE "public"."scan_check" AS ENUM('confirmed', 'differs', 'unchecked');--> statement-breakpoint
ALTER TABLE "evaluation_criteria" ADD COLUMN "scan_check" "scan_check";--> statement-breakpoint
ALTER TABLE "expert_positions" ADD COLUMN "scan_check" "scan_check";--> statement-breakpoint
ALTER TABLE "required_documents" ADD COLUMN "scan_check" "scan_check";--> statement-breakpoint
ALTER TABLE "requirements" ADD COLUMN "scan_check" "scan_check";