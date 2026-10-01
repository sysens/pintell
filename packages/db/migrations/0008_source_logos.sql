CREATE TABLE "source_logos" (
	"source" "notice_source" PRIMARY KEY NOT NULL,
	"storage_key" text NOT NULL,
	"content_type" text NOT NULL,
	"byte_size" integer NOT NULL,
	"sha256" varchar(64) NOT NULL,
	"origin_url" text NOT NULL,
	"located" text NOT NULL,
	"fetched_at" timestamp with time zone NOT NULL,
	"checked_at" timestamp with time zone NOT NULL,
	"last_error" text,
	CONSTRAINT "source_logos_sha256_hex" CHECK ("source_logos"."sha256" ~ '^[0-9a-f]{64}$'),
	CONSTRAINT "source_logos_located" CHECK ("source_logos"."located" in ('page', 'fallback')),
	CONSTRAINT "source_logos_byte_size_positive" CHECK ("source_logos"."byte_size" > 0)
);
