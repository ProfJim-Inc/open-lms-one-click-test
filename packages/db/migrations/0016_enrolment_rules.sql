CREATE TABLE "enrolment_rule_versions" (
	"organisation_id" uuid PRIMARY KEY NOT NULL,
	"version" bigint NOT NULL
);
--> statement-breakpoint
CREATE TABLE "enrolment_rules" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organisation_id" uuid NOT NULL,
	"course_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"group_id" uuid,
	"org_unit_id" uuid,
	"include_descendants" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "enrolment_rules_one_per_target" UNIQUE NULLS NOT DISTINCT("course_id","kind","group_id","org_unit_id","include_descendants"),
	CONSTRAINT "enrolment_rules_kind_known" CHECK ("enrolment_rules"."kind" in ('group', 'unit', 'organisation')),
	CONSTRAINT "enrolment_rules_target_fits_kind" CHECK (("enrolment_rules"."kind" = 'group') = ("enrolment_rules"."group_id" is not null) and ("enrolment_rules"."kind" = 'unit') = ("enrolment_rules"."org_unit_id" is not null)),
	CONSTRAINT "enrolment_rules_descendants_only_of_unit" CHECK ("enrolment_rules"."kind" = 'unit' or not "enrolment_rules"."include_descendants")
);
--> statement-breakpoint
ALTER TABLE "enrolments" ADD COLUMN "by_hand" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "enrolment_rule_versions" ADD CONSTRAINT "enrolment_rule_versions_organisation_id_organisations_id_fk" FOREIGN KEY ("organisation_id") REFERENCES "public"."organisations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "enrolment_rules" ADD CONSTRAINT "enrolment_rules_organisation_id_organisations_id_fk" FOREIGN KEY ("organisation_id") REFERENCES "public"."organisations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "enrolment_rules" ADD CONSTRAINT "enrolment_rules_course_organisation_fk" FOREIGN KEY ("course_id","organisation_id") REFERENCES "public"."courses"("id","organisation_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "enrolment_rules" ADD CONSTRAINT "enrolment_rules_group_organisation_fk" FOREIGN KEY ("group_id","organisation_id") REFERENCES "public"."groups"("id","organisation_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "enrolment_rules" ADD CONSTRAINT "enrolment_rules_unit_organisation_fk" FOREIGN KEY ("org_unit_id","organisation_id") REFERENCES "public"."org_units"("id","organisation_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "enrolment_rules_course_created" ON "enrolment_rules" USING btree ("course_id","created_at","id");--> statement-breakpoint
CREATE INDEX "enrolment_rules_group" ON "enrolment_rules" USING btree ("group_id");--> statement-breakpoint
CREATE INDEX "enrolment_rules_org_unit" ON "enrolment_rules" USING btree ("org_unit_id");--> statement-breakpoint
CREATE INDEX "enrolment_rules_org_kind" ON "enrolment_rules" USING btree ("organisation_id","kind");--> statement-breakpoint
-- Hand-written: drizzle-kit does not generate views, functions or triggers.
-- Who each rule covers now. A person can show more than once (two writers, two units, two rules):
-- readers ask whether there is a row, never how many.
CREATE VIEW "enrolment_rule_matches" AS
  SELECT r."organisation_id", r."id" AS "rule_id", r."course_id", gm."user_id"
  FROM "enrolment_rules" r
  JOIN "group_members" gm ON gm."group_id" = r."group_id"
  WHERE r."kind" = 'group'
  UNION ALL
  SELECT r."organisation_id", r."id", r."course_id", m."user_id"
  FROM "enrolment_rules" r
  JOIN "org_unit_ancestors" a
    ON a."ancestor_id" = r."org_unit_id" AND (r."include_descendants" OR a."depth" = 0)
  JOIN "org_unit_members" m ON m."org_unit_id" = a."descendant_id"
  WHERE r."kind" = 'unit'
  UNION ALL
  SELECT r."organisation_id", r."id", r."course_id", u."id"
  FROM "enrolment_rules" r
  JOIN "users" u ON u."organisation_id" = r."organisation_id"
  WHERE r."kind" = 'organisation';--> statement-breakpoint
-- Taken first by everything that applies rules, and held until its transaction ends: applies in
-- one organisation run one after the other, so each reads what the one before it committed.
-- Writes nothing for an organisation that is being deleted. Waits five seconds at most, then
-- fails with 55P03: a queue behind one long apply must not use up every connection.
CREATE FUNCTION "enrolment_rules_lock"("p_organisation" uuid) RETURNS void
LANGUAGE sql SET lock_timeout = '5s' AS $$
  INSERT INTO "public"."enrolment_rule_versions" ("organisation_id", "version")
  SELECT "id", 1 FROM "public"."organisations" WHERE "id" = "p_organisation"
  ON CONFLICT ("organisation_id") DO UPDATE SET "version" = "enrolment_rule_versions"."version" + 1;
$$;--> statement-breakpoint
-- Makes "enrolments" say what the rules say, for the given people and courses (NULL: all of them).
-- One statement whatever the number of people. A row is written only when it changes, so a second
-- run writes no enrolment. A row made by hand is never removed, and nothing is ever deleted.
-- A removed row is left as "by hand": a writer that does not know the column may bring it back,
-- and what it brings back must stay. Planned afresh each call, so a NULL scope costs nothing.
CREATE FUNCTION "enrolment_rules_apply"("p_organisation" uuid, "p_users" uuid[], "p_courses" uuid[])
RETURNS TABLE ("enrolled" integer, "restored" integer, "removed" integer)
LANGUAGE plpgsql SET plan_cache_mode = force_custom_plan AS $$
BEGIN
  "enrolled" := 0;
  "restored" := 0;
  "removed" := 0;
  -- Half way through deleting an organisation there is nothing left to keep true.
  IF NOT EXISTS (SELECT 1 FROM "public"."organisations" WHERE "id" = "p_organisation") THEN
    RETURN NEXT;
    RETURN;
  END IF;
  PERFORM "public"."enrolment_rules_lock"("p_organisation");

  -- The scope is written inside "wanted", where it reaches the indexes of each branch of the view.
  WITH "wanted" AS MATERIALIZED (
    SELECT DISTINCT m."user_id", m."course_id"
    FROM "public"."enrolment_rule_matches" m
    WHERE m."organisation_id" = "p_organisation"
      AND ("p_users" IS NULL OR m."user_id" = ANY ("p_users"))
      AND ("p_courses" IS NULL OR m."course_id" = ANY ("p_courses"))
  ), "back" AS (
    UPDATE "public"."enrolments" e SET "removed_at" = NULL, "by_hand" = false
    FROM "wanted" w, "public"."users" u
    WHERE e."user_id" = w."user_id" AND e."course_id" = w."course_id" AND e."removed_at" IS NOT NULL
      AND u."id" = e."user_id" AND u."status" <> 'deactivated'
    RETURNING 1
  ), "added" AS (
    -- The locks make a delete of the person or the course wait, instead of failing this on a key.
    INSERT INTO "public"."enrolments" ("organisation_id", "user_id", "course_id", "by_hand")
    SELECT "p_organisation", w."user_id", w."course_id", false
    FROM "wanted" w
    JOIN "public"."users" u ON u."id" = w."user_id" AND u."status" <> 'deactivated'
    JOIN "public"."courses" c ON c."id" = w."course_id"
    ORDER BY w."user_id", w."course_id"
    FOR KEY SHARE OF u, c
    ON CONFLICT ("user_id", "course_id") DO NOTHING
    RETURNING 1
  ), "gone" AS (
    UPDATE "public"."enrolments" e SET "removed_at" = now(), "by_hand" = true
    WHERE e."organisation_id" = "p_organisation" AND e."removed_at" IS NULL AND NOT e."by_hand"
      AND ("p_users" IS NULL OR e."user_id" = ANY ("p_users"))
      AND ("p_courses" IS NULL OR e."course_id" = ANY ("p_courses"))
      -- With no scope, go course by course: "enrolments" has no index on the organisation.
      AND ("p_users" IS NOT NULL OR "p_courses" IS NOT NULL OR e."course_id" IN (
        SELECT c."id" FROM "public"."courses" c WHERE c."organisation_id" = "p_organisation"))
      AND NOT EXISTS (
        SELECT 1 FROM "wanted" w WHERE w."user_id" = e."user_id" AND w."course_id" = e."course_id")
    RETURNING 1
  )
  SELECT (SELECT count(*) FROM "added"), (SELECT count(*) FROM "back"), (SELECT count(*) FROM "gone")
  INTO "enrolled", "restored", "removed";
  RETURN NEXT;
END $$;--> statement-breakpoint
-- The triggers below run an apply in the transaction of the change, whoever makes the change.
-- "changed" is the rows a statement added or removed. Organisations are taken in the order of
-- their ids, so two statements that each touch several never wait for each other in a ring.
-- A course or person that is being deleted is left out: nothing of theirs is left to keep true,
-- and waiting for the lock from inside the delete is how two transactions end up in a deadlock.
CREATE FUNCTION "enrolment_rules_after_rules"() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  "found" record;
BEGIN
  FOR "found" IN
    SELECT ch."organisation_id" AS "org", array_agg(DISTINCT ch."course_id") AS "courses"
    FROM "changed" ch JOIN "public"."courses" c ON c."id" = ch."course_id"
    GROUP BY 1 ORDER BY 1
  LOOP
    PERFORM "public"."enrolment_rules_apply"("found"."org", NULL, "found"."courses");
  END LOOP;
  RETURN NULL;
END $$;--> statement-breakpoint
CREATE FUNCTION "enrolment_rules_after_members"() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  "found" record;
BEGIN
  FOR "found" IN
    SELECT ch."organisation_id" AS "org", array_agg(DISTINCT ch."user_id") AS "users"
    FROM "changed" ch JOIN "public"."users" u ON u."id" = ch."user_id"
    GROUP BY 1 ORDER BY 1
  LOOP
    PERFORM "public"."enrolment_rules_apply"("found"."org", "found"."users", NULL);
  END LOOP;
  RETURN NULL;
END $$;--> statement-breakpoint
CREATE FUNCTION "enrolment_rules_after_people_added"() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  "org" uuid;
BEGIN
  FOR "org" IN SELECT DISTINCT "organisation_id" FROM "changed" ORDER BY 1 LOOP
    PERFORM "public"."enrolment_rules_apply"(
      "org", ARRAY(SELECT "id" FROM "changed" WHERE "organisation_id" = "org"), NULL);
  END LOOP;
  RETURN NULL;
END $$;--> statement-breakpoint
CREATE FUNCTION "enrolment_rules_after_reactivation"() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  PERFORM "public"."enrolment_rules_apply"(NEW."organisation_id", ARRAY[NEW."id"], NULL);
  RETURN NULL;
END $$;--> statement-breakpoint
CREATE FUNCTION "enrolment_rules_after_move"() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  "org" uuid;
BEGIN
  FOR "org" IN
    SELECT DISTINCT n."organisation_id" FROM "new_rows" n JOIN "old_rows" o ON o."id" = n."id"
    WHERE o."parent_id" IS DISTINCT FROM n."parent_id" ORDER BY 1
  LOOP
    -- The lock first: who sits in these units is read once no other apply can be under way.
    PERFORM "public"."enrolment_rules_lock"("org");
    PERFORM "public"."enrolment_rules_apply"("org", ARRAY(
      SELECT DISTINCT m."user_id"
      FROM "new_rows" n JOIN "old_rows" o ON o."id" = n."id"
      JOIN "public"."org_unit_ancestors" a ON a."ancestor_id" = n."id"
      JOIN "public"."org_unit_members" m ON m."org_unit_id" = a."descendant_id"
      WHERE n."organisation_id" = "org" AND o."parent_id" IS DISTINCT FROM n."parent_id"
    ), NULL);
  END LOOP;
  RETURN NULL;
END $$;--> statement-breakpoint
CREATE TRIGGER "enrolment_rules_apply_added" AFTER INSERT ON "enrolment_rules"
REFERENCING NEW TABLE AS "changed"
FOR EACH STATEMENT EXECUTE FUNCTION "enrolment_rules_after_rules"();--> statement-breakpoint
CREATE TRIGGER "enrolment_rules_apply_removed" AFTER DELETE ON "enrolment_rules"
REFERENCING OLD TABLE AS "changed"
FOR EACH STATEMENT EXECUTE FUNCTION "enrolment_rules_after_rules"();--> statement-breakpoint
-- No route updates a rule or a membership. A writer that does is read as a removal and an addition.
CREATE TRIGGER "enrolment_rules_apply_changed_from" AFTER UPDATE ON "enrolment_rules"
REFERENCING OLD TABLE AS "changed"
FOR EACH STATEMENT EXECUTE FUNCTION "enrolment_rules_after_rules"();--> statement-breakpoint
CREATE TRIGGER "enrolment_rules_apply_changed_to" AFTER UPDATE ON "enrolment_rules"
REFERENCING NEW TABLE AS "changed"
FOR EACH STATEMENT EXECUTE FUNCTION "enrolment_rules_after_rules"();--> statement-breakpoint
CREATE TRIGGER "group_members_apply_rules_added" AFTER INSERT ON "group_members"
REFERENCING NEW TABLE AS "changed"
FOR EACH STATEMENT EXECUTE FUNCTION "enrolment_rules_after_members"();--> statement-breakpoint
CREATE TRIGGER "group_members_apply_rules_removed" AFTER DELETE ON "group_members"
REFERENCING OLD TABLE AS "changed"
FOR EACH STATEMENT EXECUTE FUNCTION "enrolment_rules_after_members"();--> statement-breakpoint
CREATE TRIGGER "group_members_apply_rules_changed_from" AFTER UPDATE ON "group_members"
REFERENCING OLD TABLE AS "changed"
FOR EACH STATEMENT EXECUTE FUNCTION "enrolment_rules_after_members"();--> statement-breakpoint
CREATE TRIGGER "group_members_apply_rules_changed_to" AFTER UPDATE ON "group_members"
REFERENCING NEW TABLE AS "changed"
FOR EACH STATEMENT EXECUTE FUNCTION "enrolment_rules_after_members"();--> statement-breakpoint
CREATE TRIGGER "org_unit_members_apply_rules_added" AFTER INSERT ON "org_unit_members"
REFERENCING NEW TABLE AS "changed"
FOR EACH STATEMENT EXECUTE FUNCTION "enrolment_rules_after_members"();--> statement-breakpoint
CREATE TRIGGER "org_unit_members_apply_rules_removed" AFTER DELETE ON "org_unit_members"
REFERENCING OLD TABLE AS "changed"
FOR EACH STATEMENT EXECUTE FUNCTION "enrolment_rules_after_members"();--> statement-breakpoint
CREATE TRIGGER "org_unit_members_apply_rules_changed_from" AFTER UPDATE ON "org_unit_members"
REFERENCING OLD TABLE AS "changed"
FOR EACH STATEMENT EXECUTE FUNCTION "enrolment_rules_after_members"();--> statement-breakpoint
CREATE TRIGGER "org_unit_members_apply_rules_changed_to" AFTER UPDATE ON "org_unit_members"
REFERENCING NEW TABLE AS "changed"
FOR EACH STATEMENT EXECUTE FUNCTION "enrolment_rules_after_members"();--> statement-breakpoint
-- Triggers of one kind fire in the order of their names: this one has to come after
-- "org_units_relink_moved_units", which puts "org_unit_ancestors" right. A new unit has no people
-- yet, and a deleted one takes its people with it, which fires the trigger on "org_unit_members".
CREATE TRIGGER "org_units_zz_apply_rules_after_move" AFTER UPDATE ON "org_units"
REFERENCING OLD TABLE AS "old_rows" NEW TABLE AS "new_rows"
FOR EACH STATEMENT EXECUTE FUNCTION "enrolment_rules_after_move"();--> statement-breakpoint
CREATE TRIGGER "users_apply_rules_added" AFTER INSERT ON "users"
REFERENCING NEW TABLE AS "changed"
FOR EACH STATEMENT EXECUTE FUNCTION "enrolment_rules_after_people_added"();--> statement-breakpoint
-- Only a return from "deactivated": a first sign-in or a deactivation changes no enrolment.
CREATE TRIGGER "users_apply_rules_reactivated" AFTER UPDATE ON "users"
FOR EACH ROW WHEN (OLD."status" = 'deactivated' AND NEW."status" <> 'deactivated')
EXECUTE FUNCTION "enrolment_rules_after_reactivation"();
