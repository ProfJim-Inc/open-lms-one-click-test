CREATE TABLE "org_unit_ancestors" (
	"organisation_id" uuid NOT NULL,
	"ancestor_id" uuid NOT NULL,
	"descendant_id" uuid NOT NULL,
	"depth" integer NOT NULL,
	CONSTRAINT "org_unit_ancestors_pk" PRIMARY KEY("descendant_id","ancestor_id"),
	CONSTRAINT "org_unit_ancestors_one_per_depth" UNIQUE("descendant_id","depth"),
	CONSTRAINT "org_unit_ancestors_max_depth" CHECK ("org_unit_ancestors"."depth" >= 0 and "org_unit_ancestors"."depth" < 16),
	CONSTRAINT "org_unit_ancestors_self_at_zero" CHECK (("org_unit_ancestors"."depth" = 0) = ("org_unit_ancestors"."ancestor_id" = "org_unit_ancestors"."descendant_id"))
);
--> statement-breakpoint
CREATE TABLE "org_unit_tree_versions" (
	"organisation_id" uuid PRIMARY KEY NOT NULL,
	"version" bigint NOT NULL
);
--> statement-breakpoint
ALTER TABLE "org_unit_ancestors" ADD CONSTRAINT "org_unit_ancestors_ancestor_organisation_fk" FOREIGN KEY ("ancestor_id","organisation_id") REFERENCES "public"."org_units"("id","organisation_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "org_unit_ancestors" ADD CONSTRAINT "org_unit_ancestors_descendant_organisation_fk" FOREIGN KEY ("descendant_id","organisation_id") REFERENCES "public"."org_units"("id","organisation_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "org_unit_tree_versions" ADD CONSTRAINT "org_unit_tree_versions_organisation_id_organisations_id_fk" FOREIGN KEY ("organisation_id") REFERENCES "public"."organisations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "org_unit_ancestors_ancestor" ON "org_unit_ancestors" USING btree ("ancestor_id","descendant_id");--> statement-breakpoint
-- Hand-written. Rows from before this migration: stop with a reason rather than change a name or fail on an index.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM "org_units" WHERE char_length("name") NOT BETWEEN 1 AND 200) THEN
    RAISE EXCEPTION 'Cannot upgrade: a unit has no name, or a name longer than 200 characters. Rename it, then start again.';
  END IF;
  IF EXISTS (
    SELECT 1 FROM "org_units" WHERE "source" = 'manual'
    GROUP BY "organisation_id", "parent_id", lower("name") HAVING count(*) > 1
  ) THEN
    RAISE EXCEPTION 'Cannot upgrade: two units made by hand under the same parent share a name (ignoring case). Rename one of them, then start again.';
  END IF;
END $$;--> statement-breakpoint
CREATE UNIQUE INDEX "org_units_manual_top_name" ON "org_units" USING btree ("organisation_id",lower("name")) WHERE "org_units"."source" = 'manual' and "org_units"."parent_id" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "org_units_manual_sibling_name" ON "org_units" USING btree ("parent_id",lower("name")) WHERE "org_units"."source" = 'manual' and "org_units"."parent_id" is not null;--> statement-breakpoint
ALTER TABLE "org_unit_members" DROP CONSTRAINT "org_unit_members_pk";
--> statement-breakpoint
ALTER TABLE "org_unit_members" ADD CONSTRAINT "org_unit_members_pk" PRIMARY KEY("org_unit_id","user_id","source");--> statement-breakpoint
ALTER TABLE "org_units" ADD CONSTRAINT "org_units_name_length" CHECK (char_length("org_units"."name") between 1 and 200);--> statement-breakpoint
-- Hand-written. Such a row never gave anything: only organisation-wide roles were ever read.
DELETE FROM "role_assignments" WHERE "role" = 'it_admin' AND "org_unit_id" IS NOT NULL;--> statement-breakpoint
ALTER TABLE "role_assignments" ADD CONSTRAINT "role_assignments_it_admin_not_over_unit" CHECK ("role_assignments"."org_unit_id" is null or "role_assignments"."role" <> 'it_admin');--> statement-breakpoint
-- Hand-written from here to the end: drizzle-kit does not generate functions, triggers or data steps.
-- Every statement that inserts, updates or deletes units takes this before it locks any row, so
-- changes to the tree run one at a time. Held until the transaction ends. Two single statements
-- cannot deadlock on it; a transaction that already holds row locks can, and Postgres then ends one.
CREATE FUNCTION "org_unit_tree_lock"() RETURNS void
LANGUAGE sql AS $$
  SELECT pg_advisory_xact_lock(7410265114);
$$;--> statement-breakpoint
CREATE FUNCTION "org_units_lock_tree"() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  PERFORM "public"."org_unit_tree_lock"();
  RETURN NULL;
END $$;--> statement-breakpoint
CREATE TRIGGER "org_units_lock_tree" BEFORE INSERT OR UPDATE OR DELETE ON "org_units"
FOR EACH STATEMENT EXECUTE FUNCTION "org_units_lock_tree"();--> statement-breakpoint
-- Works the ancestors of the given units, and of everything inside them, out again from "parent_id"
-- as it is once the statement is over. So the order of rows in a statement does not matter, and a
-- statement is judged by the tree it leaves, not by steps on the way.
CREATE FUNCTION "org_unit_ancestors_refresh"("units" uuid[]) RETURNS void
LANGUAGE plpgsql AS $$
DECLARE
  "affected" uuid[];
BEGIN
  SELECT array_agg("id") INTO "affected" FROM (
    SELECT unnest("units") AS "id"
    UNION
    SELECT "descendant_id" FROM "public"."org_unit_ancestors" WHERE "ancestor_id" = ANY ("units")
  ) "found";
  IF "affected" IS NULL THEN
    RETURN;
  END IF;
  -- A transaction that began before another one's change fails here at repeatable read and above.
  INSERT INTO "public"."org_unit_tree_versions" ("organisation_id", "version")
  SELECT DISTINCT "organisation_id", 1 FROM "public"."org_units" WHERE "id" = ANY ("units") ORDER BY 1
  ON CONFLICT ("organisation_id") DO UPDATE SET "version" = "org_unit_tree_versions"."version" + 1;
  IF EXISTS (
    WITH RECURSIVE "up" AS (
      SELECT "id" AS "unit", "parent_id" AS "next", 0 AS "steps"
      FROM "public"."org_units" WHERE "id" = ANY ("affected")
      UNION ALL
      SELECT "up"."unit", "parent"."parent_id", "up"."steps" + 1
      FROM "up" JOIN "public"."org_units" "parent" ON "parent"."id" = "up"."next"
      WHERE "up"."steps" < 16 AND "up"."next" <> "up"."unit"
    )
    SELECT 1 FROM "up" WHERE "next" = "unit"
  ) THEN
    RAISE EXCEPTION 'A unit cannot sit under itself or under a unit inside it'
      USING ERRCODE = 'check_violation', TABLE = 'org_units', CONSTRAINT = 'org_units_no_loop';
  END IF;
  DELETE FROM "public"."org_unit_ancestors" WHERE "descendant_id" = ANY ("affected");
  -- Walks one step past the limit, so a unit that is too deep fails the check on "depth" by name.
  INSERT INTO "public"."org_unit_ancestors" ("organisation_id", "ancestor_id", "descendant_id", "depth")
  WITH RECURSIVE "up" AS (
    SELECT "organisation_id", "id" AS "ancestor_id", "id" AS "descendant_id", 0 AS "depth", "parent_id" AS "next"
    FROM "public"."org_units" WHERE "id" = ANY ("affected")
    UNION ALL
    SELECT "up"."organisation_id", "parent"."id", "up"."descendant_id", "up"."depth" + 1, "parent"."parent_id"
    FROM "up" JOIN "public"."org_units" "parent" ON "parent"."id" = "up"."next"
    WHERE "up"."depth" < 16
  )
  SELECT "organisation_id", "ancestor_id", "descendant_id", "depth" FROM "up";
END $$;--> statement-breakpoint
CREATE FUNCTION "org_units_link_new_units"() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  PERFORM "public"."org_unit_ancestors_refresh"(ARRAY(SELECT "id" FROM "new_rows"));
  RETURN NULL;
END $$;--> statement-breakpoint
CREATE FUNCTION "org_units_relink_moved_units"() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  PERFORM "public"."org_unit_ancestors_refresh"(ARRAY(
    SELECT "new_rows"."id" FROM "new_rows" JOIN "old_rows" ON "old_rows"."id" = "new_rows"."id"
    WHERE "old_rows"."parent_id" IS DISTINCT FROM "new_rows"."parent_id"
  ));
  RETURN NULL;
END $$;--> statement-breakpoint
CREATE TRIGGER "org_units_link_new_units" AFTER INSERT ON "org_units"
REFERENCING NEW TABLE AS "new_rows"
FOR EACH STATEMENT EXECUTE FUNCTION "org_units_link_new_units"();--> statement-breakpoint
CREATE TRIGGER "org_units_relink_moved_units" AFTER UPDATE ON "org_units"
REFERENCING OLD TABLE AS "old_rows" NEW TABLE AS "new_rows"
FOR EACH STATEMENT EXECUTE FUNCTION "org_units_relink_moved_units"();--> statement-breakpoint
-- Deleting a unit needs no function: the foreign keys remove its rows.
-- Only writes made from inside a trigger (the functions above, foreign-key cascades) and the rebuild
-- below may change the table. This stops accidents; it is not a wall against someone who means to.
CREATE FUNCTION "org_unit_ancestors_refuse_direct_write"() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF pg_trigger_depth() < 2 AND coalesce(current_setting('org_units.writing_ancestors', true), 'off') <> 'on' THEN
    RAISE EXCEPTION 'org_unit_ancestors is worked out from org_units. Change org_units, or run org_unit_ancestors_rebuild().'
      USING ERRCODE = 'check_violation', TABLE = 'org_unit_ancestors', CONSTRAINT = 'org_unit_ancestors_derived';
  END IF;
  RETURN NULL;
END $$;--> statement-breakpoint
CREATE TRIGGER "org_unit_ancestors_refuse_direct_write" BEFORE INSERT OR UPDATE OR DELETE ON "org_unit_ancestors"
FOR EACH STATEMENT EXECUTE FUNCTION "org_unit_ancestors_refuse_direct_write"();--> statement-breakpoint
-- Fills the table for every unit. The migration uses it for the units that exist already; run it by
-- hand after loading data with triggers off (a restore with --disable-triggers, a replica made primary).
CREATE FUNCTION "org_unit_ancestors_rebuild"() RETURNS void
LANGUAGE plpgsql AS $$
BEGIN
  PERFORM "public"."org_unit_tree_lock"();
  PERFORM set_config('org_units.writing_ancestors', 'on', true);
  DELETE FROM "public"."org_unit_ancestors";
  PERFORM "public"."org_unit_ancestors_refresh"(ARRAY(SELECT "id" FROM "public"."org_units"));
  PERFORM set_config('org_units.writing_ancestors', 'off', true);
END $$;--> statement-breakpoint
-- Existing units: stop with a reason when the tree has a loop or is too deep, then fill the table.
DO $$
BEGIN
  IF EXISTS (
    WITH RECURSIVE "up" AS (
      SELECT "id", "parent_id" AS "next", 0 AS "steps" FROM "org_units"
      UNION ALL
      SELECT "up"."id", "parent"."parent_id", "up"."steps" + 1
      FROM "up" JOIN "org_units" "parent" ON "parent"."id" = "up"."next"
      WHERE "up"."steps" < 16
    )
    SELECT 1 FROM "up" WHERE "steps" = 16
  ) THEN
    RAISE EXCEPTION 'Cannot upgrade: the organisation tree has a loop, or a unit sits more than 16 levels deep. Move the unit, then start again.';
  END IF;
END $$;--> statement-breakpoint
SELECT "org_unit_ancestors_rebuild"();
