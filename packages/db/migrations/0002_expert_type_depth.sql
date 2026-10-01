-- The expert taxonomy is exactly two levels deep: families, and roles under
-- them. Every expert hangs off a role, so the experts of a family are one join
-- away rather than a recursive walk. Enforced here rather than in the API
-- because seed scripts and SQL consoles never pass through its validation, and
-- a third level created that way would surface much later as a listing that
-- silently lost a role.
CREATE FUNCTION expert_types_enforce_two_levels() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.parent_slug IS NOT NULL THEN
    IF EXISTS (
      SELECT 1 FROM expert_types WHERE slug = NEW.parent_slug AND parent_slug IS NOT NULL
    ) THEN
      RAISE EXCEPTION 'expert type "%" cannot sit under role "%": pick a family', NEW.slug, NEW.parent_slug
        USING ERRCODE = 'check_violation';
    END IF;
    IF EXISTS (SELECT 1 FROM expert_types WHERE parent_slug = NEW.slug) THEN
      RAISE EXCEPTION 'expert type "%" has roles under it and cannot become a role', NEW.slug
        USING ERRCODE = 'check_violation';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER expert_types_two_levels
BEFORE INSERT OR UPDATE OF slug, parent_slug ON expert_types
FOR EACH ROW EXECUTE FUNCTION expert_types_enforce_two_levels();
