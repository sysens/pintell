-- Three fixes from the November 2026 audit of the tender list.
--
-- 1. A prequalification invitation is an opportunity (OPPORTUNITY_NOTICE_TYPES):
--    the open-opportunity partial index takes the new literal list.
-- 2. Search folds accents: the stored vector is rebuilt through
--    immutable_unaccent(), and the query is folded the same way
--    (noticeSearchQuery). unaccent() itself is only STABLE, because its
--    dictionary could change, so a generated column cannot call it; the wrapper
--    names the dictionary and is declared IMMUTABLE. Rebuilding the column
--    rewrites the table once (about a minute at 32,000 notices).
-- 3. Country names stored before the spelling dictionary covered them
--    (canonicalCountry in @pintell/domain) take their canonical spelling, so
--    one country is one filter value. The mirror writes canonical names from
--    this release on.
CREATE OR REPLACE FUNCTION immutable_unaccent(text) RETURNS text
  LANGUAGE sql IMMUTABLE PARALLEL SAFE STRICT
  AS $$ SELECT public.unaccent('public.unaccent'::regdictionary, $1) $$;
--> statement-breakpoint
DROP INDEX "notices_open_opportunity_idx";
--> statement-breakpoint
ALTER TABLE "notices" drop column "search_vector";
--> statement-breakpoint
ALTER TABLE "notices" ADD COLUMN "search_vector" "tsvector" GENERATED ALWAYS AS (setweight(to_tsvector('english', immutable_unaccent(coalesce("notices"."title", ''))), 'A') || setweight(to_tsvector('english', immutable_unaccent(coalesce("notices"."project_name", '') || ' ' || coalesce("notices"."bid_reference", '') || ' ' || coalesce("notices"."contact_organization", ''))), 'B') || setweight(to_tsvector('english', immutable_unaccent(coalesce("notices"."body_html", ''))), 'C')) STORED;
--> statement-breakpoint
CREATE INDEX "notices_search_vector_idx" ON "notices" USING gin ("search_vector");
--> statement-breakpoint
CREATE INDEX "notices_open_opportunity_idx" ON "notices" USING btree ("deadline_at") WHERE "notices"."notice_type" in ('Request for Expression of Interest', 'Invitation for Bids', 'Invitation for Prequalification');
--> statement-breakpoint
WITH spelling(variant, canonical) AS (
  VALUES
    ('Turkey', 'Turkiye'),
    ('Türkiye', 'Turkiye'),
    ('Bosnia And Herzegovina', 'Bosnia and Herzegovina'),
    ('Egypt', 'Egypt, Arab Republic of'),
    ('Côte d''Ivoire', 'Cote d''Ivoire'),
    ('Côte d’Ivoire', 'Cote d''Ivoire'),
    ('Ivory Coast', 'Cote d''Ivoire'),
    ('Congo, The Democratic Republic of the', 'Congo, Democratic Republic of'),
    ('Democratic Republic of the Congo', 'Congo, Democratic Republic of'),
    ('Dem. Rep. Congo', 'Congo, Democratic Republic of'),
    ('DR Congo', 'Congo, Democratic Republic of'),
    ('Moldova, Republic of', 'Moldova'),
    ('Republic of Moldova', 'Moldova'),
    ('Kyrgyzstan', 'Kyrgyz Republic'),
    ('Russia', 'Russian Federation'),
    ('Republic of India', 'India'),
    ('Lao PDR', 'Lao People''s Democratic Republic'),
    ('Laos', 'Lao People''s Democratic Republic'),
    ('Vietnam', 'Viet Nam'),
    ('Bénin', 'Benin'),
    ('Sénégal', 'Senegal')
)
UPDATE "notices" SET "country" = spelling.canonical FROM spelling WHERE "notices"."country" = spelling.variant;
--> statement-breakpoint
WITH spelling(variant, canonical) AS (
  VALUES
    ('Turkey', 'Turkiye'),
    ('Türkiye', 'Turkiye'),
    ('Bosnia And Herzegovina', 'Bosnia and Herzegovina'),
    ('Egypt', 'Egypt, Arab Republic of'),
    ('Côte d''Ivoire', 'Cote d''Ivoire'),
    ('Côte d’Ivoire', 'Cote d''Ivoire'),
    ('Ivory Coast', 'Cote d''Ivoire'),
    ('Congo, The Democratic Republic of the', 'Congo, Democratic Republic of'),
    ('Democratic Republic of the Congo', 'Congo, Democratic Republic of'),
    ('Dem. Rep. Congo', 'Congo, Democratic Republic of'),
    ('DR Congo', 'Congo, Democratic Republic of'),
    ('Moldova, Republic of', 'Moldova'),
    ('Republic of Moldova', 'Moldova'),
    ('Kyrgyzstan', 'Kyrgyz Republic'),
    ('Russia', 'Russian Federation'),
    ('Republic of India', 'India'),
    ('Lao PDR', 'Lao People''s Democratic Republic'),
    ('Laos', 'Lao People''s Democratic Republic'),
    ('Vietnam', 'Viet Nam'),
    ('Bénin', 'Benin'),
    ('Sénégal', 'Senegal')
)
UPDATE "notices" SET "countries" = (
  SELECT array_agg(merged.name ORDER BY merged.first_at)
  FROM (
    SELECT coalesce(spelling.canonical, listed.name) AS name, min(listed.at) AS first_at
    FROM unnest("notices"."countries") WITH ORDINALITY AS listed(name, at)
    LEFT JOIN spelling ON spelling.variant = listed.name
    GROUP BY 1
  ) AS merged
)
WHERE "notices"."countries" && (SELECT array_agg(variant) FROM spelling);
