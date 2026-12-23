CREATE TABLE "learning_path_courses" (
	"path_id" uuid NOT NULL,
	"course_id" uuid NOT NULL,
	"organisation_id" uuid NOT NULL,
	"position" integer NOT NULL,
	CONSTRAINT "learning_path_courses_pk" PRIMARY KEY("path_id","course_id"),
	CONSTRAINT "learning_path_courses_position_range" CHECK ("learning_path_courses"."position" between 0 and 49)
);
--> statement-breakpoint
CREATE TABLE "learning_paths" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organisation_id" uuid NOT NULL,
	"title" text NOT NULL,
	"description" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "learning_paths_id_organisation_id_unique" UNIQUE("id","organisation_id"),
	CONSTRAINT "learning_paths_title_length" CHECK (char_length("learning_paths"."title") between 1 and 200),
	CONSTRAINT "learning_paths_description_length" CHECK (char_length("learning_paths"."description") <= 5000)
);
--> statement-breakpoint
CREATE TABLE "learning_path_assignments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organisation_id" uuid NOT NULL,
	"path_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"user_id" uuid,
	"group_id" uuid,
	"org_unit_id" uuid,
	"include_descendants" boolean DEFAULT false NOT NULL,
	"due_at" timestamp with time zone,
	"due_days" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "learning_path_assignments_one_per_target" UNIQUE NULLS NOT DISTINCT("path_id","kind","user_id","group_id","org_unit_id","include_descendants"),
	CONSTRAINT "learning_path_assignments_kind_known" CHECK ("learning_path_assignments"."kind" in ('person', 'group', 'unit', 'organisation')),
	CONSTRAINT "learning_path_assignments_target_fits_kind" CHECK (("learning_path_assignments"."kind" = 'person') = ("learning_path_assignments"."user_id" is not null)
      and ("learning_path_assignments"."kind" = 'group') = ("learning_path_assignments"."group_id" is not null)
      and ("learning_path_assignments"."kind" = 'unit') = ("learning_path_assignments"."org_unit_id" is not null)),
	CONSTRAINT "learning_path_assignments_descendants_only_of_unit" CHECK ("learning_path_assignments"."kind" = 'unit' or not "learning_path_assignments"."include_descendants"),
	CONSTRAINT "learning_path_assignments_one_due_kind" CHECK ("learning_path_assignments"."due_at" is null or "learning_path_assignments"."due_days" is null),
	CONSTRAINT "learning_path_assignments_due_days_range" CHECK ("learning_path_assignments"."due_days" between 1 and 3650)
);
--> statement-breakpoint
CREATE TABLE "learning_path_coverage" (
	"assignment_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"organisation_id" uuid NOT NULL,
	"since" timestamp with time zone NOT NULL,
	"ended_at" timestamp with time zone,
	CONSTRAINT "learning_path_coverage_pk" PRIMARY KEY("assignment_id","user_id")
);
--> statement-breakpoint
CREATE TABLE "learning_path_learners" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organisation_id" uuid NOT NULL,
	"path_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"assigned_at" timestamp with time zone DEFAULT now() NOT NULL,
	"due_at" timestamp with time zone,
	"removed_at" timestamp with time zone,
	CONSTRAINT "learning_path_learners_path_user" UNIQUE("path_id","user_id")
);
--> statement-breakpoint
ALTER TABLE "learning_path_courses" ADD CONSTRAINT "learning_path_courses_organisation_id_organisations_id_fk" FOREIGN KEY ("organisation_id") REFERENCES "public"."organisations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "learning_path_courses" ADD CONSTRAINT "learning_path_courses_path_organisation_fk" FOREIGN KEY ("path_id","organisation_id") REFERENCES "public"."learning_paths"("id","organisation_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "learning_path_courses" ADD CONSTRAINT "learning_path_courses_course_organisation_fk" FOREIGN KEY ("course_id","organisation_id") REFERENCES "public"."courses"("id","organisation_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "learning_paths" ADD CONSTRAINT "learning_paths_organisation_id_organisations_id_fk" FOREIGN KEY ("organisation_id") REFERENCES "public"."organisations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "learning_path_assignments" ADD CONSTRAINT "learning_path_assignments_organisation_id_organisations_id_fk" FOREIGN KEY ("organisation_id") REFERENCES "public"."organisations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "learning_path_assignments" ADD CONSTRAINT "learning_path_assignments_path_organisation_fk" FOREIGN KEY ("path_id","organisation_id") REFERENCES "public"."learning_paths"("id","organisation_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "learning_path_assignments" ADD CONSTRAINT "learning_path_assignments_user_organisation_fk" FOREIGN KEY ("user_id","organisation_id") REFERENCES "public"."users"("id","organisation_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "learning_path_assignments" ADD CONSTRAINT "learning_path_assignments_group_organisation_fk" FOREIGN KEY ("group_id","organisation_id") REFERENCES "public"."groups"("id","organisation_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "learning_path_assignments" ADD CONSTRAINT "learning_path_assignments_unit_organisation_fk" FOREIGN KEY ("org_unit_id","organisation_id") REFERENCES "public"."org_units"("id","organisation_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "learning_path_coverage" ADD CONSTRAINT "learning_path_coverage_assignment_id_learning_path_assignments_id_fk" FOREIGN KEY ("assignment_id") REFERENCES "public"."learning_path_assignments"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "learning_path_coverage" ADD CONSTRAINT "learning_path_coverage_organisation_id_organisations_id_fk" FOREIGN KEY ("organisation_id") REFERENCES "public"."organisations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "learning_path_coverage" ADD CONSTRAINT "learning_path_coverage_user_organisation_fk" FOREIGN KEY ("user_id","organisation_id") REFERENCES "public"."users"("id","organisation_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "learning_path_learners" ADD CONSTRAINT "learning_path_learners_organisation_id_organisations_id_fk" FOREIGN KEY ("organisation_id") REFERENCES "public"."organisations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "learning_path_learners" ADD CONSTRAINT "learning_path_learners_path_organisation_fk" FOREIGN KEY ("path_id","organisation_id") REFERENCES "public"."learning_paths"("id","organisation_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "learning_path_learners" ADD CONSTRAINT "learning_path_learners_user_organisation_fk" FOREIGN KEY ("user_id","organisation_id") REFERENCES "public"."users"("id","organisation_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "learning_path_courses_course" ON "learning_path_courses" USING btree ("course_id");--> statement-breakpoint
CREATE INDEX "learning_paths_org_title" ON "learning_paths" USING btree ("organisation_id",lower("title"),"id");--> statement-breakpoint
CREATE INDEX "learning_path_assignments_path_created" ON "learning_path_assignments" USING btree ("path_id","created_at","id");--> statement-breakpoint
CREATE INDEX "learning_path_assignments_user" ON "learning_path_assignments" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "learning_path_assignments_group" ON "learning_path_assignments" USING btree ("group_id");--> statement-breakpoint
CREATE INDEX "learning_path_assignments_org_unit" ON "learning_path_assignments" USING btree ("org_unit_id");--> statement-breakpoint
CREATE INDEX "learning_path_assignments_org_kind" ON "learning_path_assignments" USING btree ("organisation_id","kind");--> statement-breakpoint
CREATE INDEX "learning_path_coverage_user" ON "learning_path_coverage" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "learning_path_learners_path_due" ON "learning_path_learners" USING btree ("path_id","due_at","user_id") WHERE "learning_path_learners"."removed_at" is null;--> statement-breakpoint
CREATE INDEX "learning_path_learners_user" ON "learning_path_learners" USING btree ("user_id");--> statement-breakpoint
-- Hand-written: drizzle-kit does not generate views, functions or triggers.
-- Who each assignment gives its path to now. A person can show more than once.
CREATE VIEW "learning_path_assignment_matches" AS
  SELECT a."organisation_id", a."id" AS "assignment_id", a."path_id", a."user_id"
  FROM "learning_path_assignments" a
  WHERE a."kind" = 'person'
  UNION ALL
  SELECT a."organisation_id", a."id", a."path_id", gm."user_id"
  FROM "learning_path_assignments" a
  JOIN "group_members" gm ON gm."group_id" = a."group_id"
  WHERE a."kind" = 'group'
  UNION ALL
  SELECT a."organisation_id", a."id", a."path_id", m."user_id"
  FROM "learning_path_assignments" a
  JOIN "org_unit_ancestors" anc
    ON anc."ancestor_id" = a."org_unit_id" AND (a."include_descendants" OR anc."depth" = 0)
  JOIN "org_unit_members" m ON m."org_unit_id" = anc."descendant_id"
  WHERE a."kind" = 'unit'
  UNION ALL
  SELECT a."organisation_id", a."id", a."path_id", u."id"
  FROM "learning_path_assignments" a
  JOIN "users" u ON u."organisation_id" = a."organisation_id"
  WHERE a."kind" = 'organisation';--> statement-breakpoint
-- The courses of a path reach its people the way a rule's course does. "source" says which
-- holds the row (added at the end, so the view keeps its columns); "rule_id" is the path's id.
CREATE OR REPLACE VIEW "enrolment_rule_matches" AS
  SELECT r."organisation_id", r."id" AS "rule_id", r."course_id", gm."user_id",
    'rule'::text AS "source"
  FROM "enrolment_rules" r
  JOIN "group_members" gm ON gm."group_id" = r."group_id"
  WHERE r."kind" = 'group'
  UNION ALL
  SELECT r."organisation_id", r."id", r."course_id", m."user_id", 'rule'
  FROM "enrolment_rules" r
  JOIN "org_unit_ancestors" a
    ON a."ancestor_id" = r."org_unit_id" AND (r."include_descendants" OR a."depth" = 0)
  JOIN "org_unit_members" m ON m."org_unit_id" = a."descendant_id"
  WHERE r."kind" = 'unit'
  UNION ALL
  SELECT r."organisation_id", r."id", r."course_id", u."id", 'rule'
  FROM "enrolment_rules" r
  JOIN "users" u ON u."organisation_id" = r."organisation_id"
  WHERE r."kind" = 'organisation'
  UNION ALL
  SELECT l."organisation_id", l."path_id", pc."course_id", l."user_id", 'path'
  FROM "learning_path_learners" l
  JOIN "learning_path_courses" pc ON pc."path_id" = l."path_id"
  WHERE l."removed_at" IS NULL;--> statement-breakpoint
-- Makes "learning_path_learners" say what the assignments say, for the given people and paths
-- (NULL: all of them). Two statements whatever the number of people; a row is written only when
-- it changes. Under the lock of the enrolment rules, so it runs one after the other with them.
-- First since when each assignment covers each person, then who is on the path and by when. A due
-- date is the earliest of the assignments that cover the person: days count from the start of
-- each, and a fixed date that had passed at the start is no due date. "assigned_at" is when the
-- person first got the path. A removed row keeps its due date.
-- EXECUTE plans each statement for the people it is about. "plan_cache_mode" would do that too, but
-- it also reaches the checks of the foreign keys, one for each row written. Those were then planned
-- for the organisation by name, and for one that Postgres has no statistics on yet each check read
-- through its people: two minutes for 20,000. A connection can also hold a plan for these checks
-- from when the tables were small, so a large change starts with DISCARD PLANS.
CREATE FUNCTION "learning_paths_apply"("p_organisation" uuid, "p_users" uuid[], "p_paths" uuid[])
RETURNS TABLE ("added" integer, "restored" integer, "removed" integer, "redated" integer)
LANGUAGE plpgsql AS $$
DECLARE
  -- Someone who comes back within this time never left: a sync that takes a person out and puts
  -- them back, or a move made in two steps, starts no due date again.
  "short_absence" CONSTANT interval := '24 hours';
BEGIN
  "added" := 0;
  "restored" := 0;
  "removed" := 0;
  "redated" := 0;
  IF NOT EXISTS (SELECT 1 FROM "public"."organisations" WHERE "id" = "p_organisation") THEN
    RETURN NEXT;
    RETURN;
  END IF;
  PERFORM "public"."enrolment_rules_lock"("p_organisation");
  IF "p_users" IS NULL OR cardinality("p_users") > 100 THEN
    DISCARD PLANS;
  END IF;

  EXECUTE $q$
  WITH "matched" AS MATERIALIZED (
    SELECT DISTINCT m."assignment_id", m."user_id"
    FROM "public"."learning_path_assignment_matches" m
    WHERE m."organisation_id" = $1
      AND ($2 IS NULL OR m."user_id" = ANY ($2))
      AND ($3 IS NULL OR m."path_id" = ANY ($3))
  ), "changed" AS MATERIALIZED (
    -- A full join cannot be planned as a nested loop, which on rows not analysed yet compared
    -- every person with every other.
    SELECT coalesce(m."assignment_id", c."assignment_id") AS "assignment_id",
      coalesce(m."user_id", c."user_id") AS "user_id",
      m."user_id" IS NOT NULL AS "covers", c."since", c."ended_at"
    FROM "matched" m
    FULL JOIN (
      SELECT c."assignment_id", c."user_id", c."since", c."ended_at"
      FROM "public"."learning_path_coverage" c
      JOIN "public"."learning_path_assignments" a ON a."id" = c."assignment_id"
      WHERE a."organisation_id" = $1
        AND ($2 IS NULL OR c."user_id" = ANY ($2))
        AND ($3 IS NULL OR a."path_id" = ANY ($3))
    ) c ON c."assignment_id" = m."assignment_id" AND c."user_id" = m."user_id"
    WHERE (m."user_id" IS NOT NULL) <> (c."user_id" IS NOT NULL AND c."ended_at" IS NULL)
    ORDER BY 1, 2
  )
  -- The locks make a delete of the person or the assignment wait, instead of failing this on a key.
  -- Each is looked up by its id: a plain join could be planned to compare each person with each.
  INSERT INTO "public"."learning_path_coverage" AS c
    ("assignment_id", "user_id", "organisation_id", "since", "ended_at")
  SELECT ch."assignment_id", ch."user_id", $1,
    CASE WHEN NOT ch."covers" OR ch."ended_at" > now() - $4 THEN ch."since" ELSE now() END,
    CASE WHEN ch."covers" THEN NULL ELSE now() END
  FROM "changed" ch
  CROSS JOIN LATERAL (SELECT FROM "public"."users" u WHERE u."id" = ch."user_id"
    AND (NOT ch."covers" OR u."status" <> 'deactivated') FOR KEY SHARE) u
  CROSS JOIN LATERAL (SELECT FROM "public"."learning_path_assignments" a
    WHERE a."id" = ch."assignment_id" FOR KEY SHARE) a
  ON CONFLICT ("assignment_id", "user_id")
    DO UPDATE SET "since" = excluded."since", "ended_at" = excluded."ended_at"
  $q$ USING "p_organisation", "p_users", "p_paths", "short_absence";

  EXECUTE $q$
  WITH "covered" AS MATERIALIZED (
    SELECT a."path_id", c."user_id", min(CASE WHEN a."due_at" >= c."since" THEN a."due_at"
      ELSE c."since" + a."due_days" * interval '24 hours' END) AS "due"
    FROM "public"."learning_path_coverage" c
    JOIN "public"."learning_path_assignments" a ON a."id" = c."assignment_id"
    WHERE a."organisation_id" = $1 AND c."ended_at" IS NULL
      AND ($2 IS NULL OR c."user_id" = ANY ($2))
      AND ($3 IS NULL OR a."path_id" = ANY ($3))
    GROUP BY a."path_id", c."user_id"
  ), "changed" AS MATERIALIZED (
    -- "standing" is NULL for a person who never had the path.
    SELECT coalesce(c."path_id", l."path_id") AS "path_id", coalesce(c."user_id", l."user_id") AS "user_id",
      c."user_id" IS NOT NULL AS "covers", l."standing",
      CASE WHEN c."user_id" IS NOT NULL THEN c."due" ELSE l."due_at" END AS "due"
    FROM "covered" c
    FULL JOIN (
      SELECT l."path_id", l."user_id", l."due_at", l."removed_at" IS NULL AS "standing"
      FROM "public"."learning_path_learners" l
      -- By the paths of the organisation: there is no index on the organisation itself.
      JOIN "public"."learning_paths" p ON p."id" = l."path_id"
      WHERE p."organisation_id" = $1
        AND ($2 IS NULL OR l."user_id" = ANY ($2))
        AND ($3 IS NULL OR l."path_id" = ANY ($3))
    ) l ON l."path_id" = c."path_id" AND l."user_id" = c."user_id"
    WHERE (c."user_id" IS NOT NULL) <> coalesce(l."standing", false)
      OR (c."user_id" IS NOT NULL AND l."due_at" IS DISTINCT FROM c."due")
    ORDER BY 1, 2
  ), "saved" AS (
    INSERT INTO "public"."learning_path_learners"
      ("organisation_id", "path_id", "user_id", "due_at", "removed_at")
    SELECT $1, ch."path_id", ch."user_id", ch."due",
      CASE WHEN ch."covers" THEN NULL ELSE now() END
    FROM "changed" ch
    CROSS JOIN LATERAL (
      SELECT FROM "public"."users" u WHERE u."id" = ch."user_id" FOR KEY SHARE) u
    ON CONFLICT ("path_id", "user_id")
      DO UPDATE SET "due_at" = excluded."due_at", "removed_at" = excluded."removed_at"
  )
  SELECT count(*) FILTER (WHERE "covers" AND "standing" IS NULL),
    count(*) FILTER (WHERE "covers" AND NOT "standing"),
    count(*) FILTER (WHERE NOT "covers"),
    count(*) FILTER (WHERE "covers" AND "standing")
  FROM "changed"
  $q$ INTO "added", "restored", "removed", "redated" USING "p_organisation", "p_users", "p_paths";
  RETURN NEXT;
END $$;--> statement-breakpoint
-- The triggers below run in the transaction of the change, whoever makes it. A person or a path
-- that is being deleted is left out: nothing of theirs is left to keep true, and waiting for the
-- lock from inside a delete is how two transactions end up in a deadlock.
CREATE FUNCTION "learning_paths_after_assignments"() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  "found" record;
BEGIN
  FOR "found" IN
    SELECT ch."organisation_id" AS "org", array_agg(DISTINCT ch."path_id") AS "paths"
    FROM "changed" ch JOIN "public"."learning_paths" p ON p."id" = ch."path_id"
    WHERE ch."user_id" IS NULL OR EXISTS (SELECT 1 FROM "public"."users" u WHERE u."id" = ch."user_id")
    GROUP BY 1 ORDER BY 1
  LOOP
    PERFORM "public"."learning_paths_apply"("found"."org", NULL, "found"."paths");
  END LOOP;
  RETURN NULL;
END $$;--> statement-breakpoint
CREATE FUNCTION "learning_paths_after_members"() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  "found" record;
BEGIN
  FOR "found" IN
    SELECT ch."organisation_id" AS "org", array_agg(DISTINCT ch."user_id") AS "users"
    FROM "changed" ch JOIN "public"."users" u ON u."id" = ch."user_id"
    GROUP BY 1 ORDER BY 1
  LOOP
    PERFORM "public"."learning_paths_apply"("found"."org", "found"."users", NULL);
  END LOOP;
  RETURN NULL;
END $$;--> statement-breakpoint
CREATE FUNCTION "learning_paths_after_people_added"() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  "org" uuid;
BEGIN
  FOR "org" IN SELECT DISTINCT "organisation_id" FROM "changed" ORDER BY 1 LOOP
    PERFORM "public"."learning_paths_apply"(
      "org", ARRAY(SELECT "id" FROM "changed" WHERE "organisation_id" = "org"), NULL);
  END LOOP;
  RETURN NULL;
END $$;--> statement-breakpoint
CREATE FUNCTION "learning_paths_after_reactivation"() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  PERFORM "public"."learning_paths_apply"(NEW."organisation_id", ARRAY[NEW."id"], NULL);
  RETURN NULL;
END $$;--> statement-breakpoint
CREATE FUNCTION "learning_paths_after_move"() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  "org" uuid;
BEGIN
  FOR "org" IN
    SELECT DISTINCT n."organisation_id" FROM "new_rows" n JOIN "old_rows" o ON o."id" = n."id"
    WHERE o."parent_id" IS DISTINCT FROM n."parent_id" ORDER BY 1
  LOOP
    PERFORM "public"."enrolment_rules_lock"("org");
    PERFORM "public"."learning_paths_apply"("org", ARRAY(
      SELECT DISTINCT m."user_id"
      FROM "new_rows" n JOIN "old_rows" o ON o."id" = n."id"
      JOIN "public"."org_unit_ancestors" a ON a."ancestor_id" = n."id"
      JOIN "public"."org_unit_members" m ON m."org_unit_id" = a."descendant_id"
      WHERE n."organisation_id" = "org" AND o."parent_id" IS DISTINCT FROM n."parent_id"
    ), NULL);
  END LOOP;
  RETURN NULL;
END $$;--> statement-breakpoint
-- A learner row that comes, goes or comes back changes their enrolments; a new due date does not.
-- Given as two lists of the same length: the path and the person of each row.
CREATE FUNCTION "learning_paths_learners_enrol"("p_paths" uuid[], "p_users" uuid[]) RETURNS void
LANGUAGE plpgsql AS $$
DECLARE
  "found" record;
BEGIN
  FOR "found" IN EXECUTE $q$
    SELECT p."organisation_id" AS "org", array_agg(DISTINCT r."user_id") AS "users",
      array_agg(DISTINCT pc."course_id") AS "courses"
    FROM unnest($1, $2) AS r("path_id", "user_id")
    JOIN "public"."users" u ON u."id" = r."user_id"
    JOIN "public"."learning_paths" p ON p."id" = r."path_id"
    JOIN "public"."learning_path_courses" pc ON pc."path_id" = r."path_id"
    GROUP BY 1 ORDER BY 1
  $q$ USING "p_paths", "p_users"
  LOOP
    PERFORM "public"."enrolment_rules_apply"("found"."org", "found"."users", "found"."courses");
  END LOOP;
END $$;--> statement-breakpoint
CREATE FUNCTION "learning_paths_after_learners"() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  PERFORM "public"."learning_paths_learners_enrol"(
    ARRAY(SELECT "path_id" FROM "changed" ORDER BY "id"),
    ARRAY(SELECT "user_id" FROM "changed" ORDER BY "id"));
  RETURN NULL;
END $$;--> statement-breakpoint
CREATE FUNCTION "learning_paths_after_learners_changed"() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  "paths" uuid[];
  "users" uuid[];
BEGIN
  -- Grouped, not joined: Postgres keeps this plan for the connection, and one made for a change of
  -- no rows joins them one by one. A row that was taken away or given back has one "removed_at".
  SELECT array_agg(c."path_id"), array_agg(c."user_id") INTO "paths", "users"
  FROM (
    SELECT b."path_id", b."user_id"
    FROM (
      SELECT "id", "path_id", "user_id", "removed_at" FROM "old_rows"
      UNION ALL
      SELECT "id", "path_id", "user_id", "removed_at" FROM "new_rows"
    ) b
    GROUP BY b."id", b."path_id", b."user_id"
    HAVING count(b."removed_at") = 1
  ) c;
  IF "paths" IS NOT NULL THEN
    PERFORM "public"."learning_paths_learners_enrol"("paths", "users");
  END IF;
  RETURN NULL;
END $$;--> statement-breakpoint
CREATE FUNCTION "learning_paths_after_courses"() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  "found" record;
BEGIN
  FOR "found" IN
    SELECT ch."organisation_id" AS "org", array_agg(DISTINCT ch."course_id") AS "courses"
    FROM "changed" ch
    JOIN "public"."courses" c ON c."id" = ch."course_id"
    JOIN "public"."learning_paths" p ON p."id" = ch."path_id"
    GROUP BY 1 ORDER BY 1
  LOOP
    PERFORM "public"."enrolment_rules_apply"("found"."org", NULL, "found"."courses");
  END LOOP;
  RETURN NULL;
END $$;--> statement-breakpoint
-- A new order changes nobody's enrolments, so only a row that names another course counts.
CREATE FUNCTION "learning_paths_after_courses_changed"() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  "found" record;
BEGIN
  FOR "found" IN
    SELECT ch."organisation_id" AS "org", array_agg(DISTINCT ch."course_id") AS "courses"
    FROM (
      (SELECT "organisation_id", "path_id", "course_id" FROM "old_rows"
        EXCEPT SELECT "organisation_id", "path_id", "course_id" FROM "new_rows")
      UNION ALL
      (SELECT "organisation_id", "path_id", "course_id" FROM "new_rows"
        EXCEPT SELECT "organisation_id", "path_id", "course_id" FROM "old_rows")
    ) ch
    GROUP BY 1 ORDER BY 1
  LOOP
    PERFORM "public"."enrolment_rules_apply"("found"."org", NULL, "found"."courses");
  END LOOP;
  RETURN NULL;
END $$;--> statement-breakpoint
CREATE TRIGGER "learning_path_assignments_apply_added" AFTER INSERT ON "learning_path_assignments"
REFERENCING NEW TABLE AS "changed"
FOR EACH STATEMENT EXECUTE FUNCTION "learning_paths_after_assignments"();--> statement-breakpoint
CREATE TRIGGER "learning_path_assignments_apply_removed" AFTER DELETE ON "learning_path_assignments"
REFERENCING OLD TABLE AS "changed"
FOR EACH STATEMENT EXECUTE FUNCTION "learning_paths_after_assignments"();--> statement-breakpoint
CREATE TRIGGER "learning_path_assignments_apply_changed_from" AFTER UPDATE ON "learning_path_assignments"
REFERENCING OLD TABLE AS "changed"
FOR EACH STATEMENT EXECUTE FUNCTION "learning_paths_after_assignments"();--> statement-breakpoint
CREATE TRIGGER "learning_path_assignments_apply_changed_to" AFTER UPDATE ON "learning_path_assignments"
REFERENCING NEW TABLE AS "changed"
FOR EACH STATEMENT EXECUTE FUNCTION "learning_paths_after_assignments"();--> statement-breakpoint
CREATE TRIGGER "learning_path_learners_enrol_added" AFTER INSERT ON "learning_path_learners"
REFERENCING NEW TABLE AS "changed"
FOR EACH STATEMENT EXECUTE FUNCTION "learning_paths_after_learners"();--> statement-breakpoint
CREATE TRIGGER "learning_path_learners_enrol_removed" AFTER DELETE ON "learning_path_learners"
REFERENCING OLD TABLE AS "changed"
FOR EACH STATEMENT EXECUTE FUNCTION "learning_paths_after_learners"();--> statement-breakpoint
CREATE TRIGGER "learning_path_learners_enrol_changed" AFTER UPDATE ON "learning_path_learners"
REFERENCING OLD TABLE AS "old_rows" NEW TABLE AS "new_rows"
FOR EACH STATEMENT EXECUTE FUNCTION "learning_paths_after_learners_changed"();--> statement-breakpoint
CREATE TRIGGER "learning_path_courses_enrol_added" AFTER INSERT ON "learning_path_courses"
REFERENCING NEW TABLE AS "changed"
FOR EACH STATEMENT EXECUTE FUNCTION "learning_paths_after_courses"();--> statement-breakpoint
CREATE TRIGGER "learning_path_courses_enrol_removed" AFTER DELETE ON "learning_path_courses"
REFERENCING OLD TABLE AS "changed"
FOR EACH STATEMENT EXECUTE FUNCTION "learning_paths_after_courses"();--> statement-breakpoint
CREATE TRIGGER "learning_path_courses_enrol_changed" AFTER UPDATE ON "learning_path_courses"
REFERENCING OLD TABLE AS "old_rows" NEW TABLE AS "new_rows"
FOR EACH STATEMENT EXECUTE FUNCTION "learning_paths_after_courses_changed"();--> statement-breakpoint
-- Names sort before the enrolment rule triggers of the same tables, so the people on a path are
-- right before the rules read them. Either order ends in the same rows.
CREATE TRIGGER "group_members_apply_paths_added" AFTER INSERT ON "group_members"
REFERENCING NEW TABLE AS "changed"
FOR EACH STATEMENT EXECUTE FUNCTION "learning_paths_after_members"();--> statement-breakpoint
CREATE TRIGGER "group_members_apply_paths_removed" AFTER DELETE ON "group_members"
REFERENCING OLD TABLE AS "changed"
FOR EACH STATEMENT EXECUTE FUNCTION "learning_paths_after_members"();--> statement-breakpoint
CREATE TRIGGER "group_members_apply_paths_changed_from" AFTER UPDATE ON "group_members"
REFERENCING OLD TABLE AS "changed"
FOR EACH STATEMENT EXECUTE FUNCTION "learning_paths_after_members"();--> statement-breakpoint
CREATE TRIGGER "group_members_apply_paths_changed_to" AFTER UPDATE ON "group_members"
REFERENCING NEW TABLE AS "changed"
FOR EACH STATEMENT EXECUTE FUNCTION "learning_paths_after_members"();--> statement-breakpoint
CREATE TRIGGER "org_unit_members_apply_paths_added" AFTER INSERT ON "org_unit_members"
REFERENCING NEW TABLE AS "changed"
FOR EACH STATEMENT EXECUTE FUNCTION "learning_paths_after_members"();--> statement-breakpoint
CREATE TRIGGER "org_unit_members_apply_paths_removed" AFTER DELETE ON "org_unit_members"
REFERENCING OLD TABLE AS "changed"
FOR EACH STATEMENT EXECUTE FUNCTION "learning_paths_after_members"();--> statement-breakpoint
CREATE TRIGGER "org_unit_members_apply_paths_changed_from" AFTER UPDATE ON "org_unit_members"
REFERENCING OLD TABLE AS "changed"
FOR EACH STATEMENT EXECUTE FUNCTION "learning_paths_after_members"();--> statement-breakpoint
CREATE TRIGGER "org_unit_members_apply_paths_changed_to" AFTER UPDATE ON "org_unit_members"
REFERENCING NEW TABLE AS "changed"
FOR EACH STATEMENT EXECUTE FUNCTION "learning_paths_after_members"();--> statement-breakpoint
-- After "org_units_relink_moved_units", which puts "org_unit_ancestors" right.
CREATE TRIGGER "org_units_zy_apply_paths_after_move" AFTER UPDATE ON "org_units"
REFERENCING OLD TABLE AS "old_rows" NEW TABLE AS "new_rows"
FOR EACH STATEMENT EXECUTE FUNCTION "learning_paths_after_move"();--> statement-breakpoint
CREATE TRIGGER "users_apply_paths_added" AFTER INSERT ON "users"
REFERENCING NEW TABLE AS "changed"
FOR EACH STATEMENT EXECUTE FUNCTION "learning_paths_after_people_added"();--> statement-breakpoint
CREATE TRIGGER "users_apply_paths_reactivated" AFTER UPDATE ON "users"
FOR EACH ROW WHEN (OLD."status" = 'deactivated' AND NEW."status" <> 'deactivated')
EXECUTE FUNCTION "learning_paths_after_reactivation"();--> statement-breakpoint
-- The function of 0025 with the same change as "learning_paths_apply" has: EXECUTE instead of
-- "plan_cache_mode", and DISCARD PLANS before a large change. Its statement is the same.
CREATE OR REPLACE FUNCTION "enrolment_rules_apply"("p_organisation" uuid, "p_users" uuid[], "p_courses" uuid[])
RETURNS TABLE ("enrolled" integer, "restored" integer, "removed" integer)
LANGUAGE plpgsql AS $$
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
  IF "p_users" IS NULL OR cardinality("p_users") > 100 THEN
    DISCARD PLANS;
  END IF;

  -- The scope is written inside "wanted", where it reaches the indexes of each branch of the view.
  EXECUTE $q$
  WITH "wanted" AS MATERIALIZED (
    SELECT DISTINCT m."user_id", m."course_id"
    FROM "public"."enrolment_rule_matches" m
    WHERE m."organisation_id" = $1
      AND ($2 IS NULL OR m."user_id" = ANY ($2))
      AND ($3 IS NULL OR m."course_id" = ANY ($3))
  ), "compared" AS MATERIALIZED (
    -- Every enrolment a rule may bring back or take away, beside whether a rule wants it. A full
    -- join cannot be planned as a nested loop, which compares every person with every other when
    -- Postgres expects a few rows and there are thousands. Any condition on this join can turn it
    -- into a join that can be: they go where the rows are read, below.
    SELECT s."id", s."removed_at" IS NOT NULL AS "is_removed", w."user_id" IS NOT NULL AS "is_wanted"
    FROM (
      SELECT e."id", e."user_id", e."course_id", e."removed_at" FROM "public"."enrolments" e
      WHERE e."organisation_id" = $1 AND (e."removed_at" IS NOT NULL OR NOT e."by_hand")
        AND ($2 IS NULL OR e."user_id" = ANY ($2))
        AND ($3 IS NULL OR e."course_id" = ANY ($3))
    ) s
    FULL JOIN "wanted" w ON w."user_id" = s."user_id" AND w."course_id" = s."course_id"
  ), "back" AS (
    UPDATE "public"."enrolments" e SET "removed_at" = NULL, "by_hand" = false
    WHERE e."id" = ANY (ARRAY(SELECT c."id" FROM "compared" c WHERE c."is_removed" AND c."is_wanted"))
      -- Asked again of the row itself: someone may have changed it a moment ago.
      AND e."removed_at" IS NOT NULL
      -- Looked up for each row, not joined: a join could again compare every person with every other.
      AND (SELECT u."status" FROM "public"."users" u WHERE u."id" = e."user_id") <> 'deactivated'
    RETURNING 1
  ), "added" AS (
    -- The locks make a delete of the person or the course wait, instead of failing this on a key.
    INSERT INTO "public"."enrolments" ("organisation_id", "user_id", "course_id", "by_hand")
    SELECT $1, w."user_id", w."course_id", false
    FROM "wanted" w
    JOIN "public"."users" u ON u."id" = w."user_id" AND u."status" <> 'deactivated'
    JOIN "public"."courses" c ON c."id" = w."course_id"
    ORDER BY w."user_id", w."course_id"
    FOR KEY SHARE OF u, c
    ON CONFLICT ("user_id", "course_id") DO NOTHING
    RETURNING 1
  ), "gone" AS (
    UPDATE "public"."enrolments" e SET "removed_at" = now(), "by_hand" = true
    WHERE e."id" = ANY (
        ARRAY(SELECT c."id" FROM "compared" c WHERE NOT c."is_removed" AND NOT c."is_wanted"))
      -- Not IS NULL: that would let Postgres read an index of all who stand, and search the list
      -- of ids for each of them.
      AND num_nulls(e."removed_at") = 1 AND NOT e."by_hand"
    RETURNING 1
  )
  SELECT (SELECT count(*) FROM "added"), (SELECT count(*) FROM "back"), (SELECT count(*) FROM "gone")
  $q$ INTO "enrolled", "restored", "removed" USING "p_organisation", "p_users", "p_courses";
  RETURN NEXT;
END $$;
