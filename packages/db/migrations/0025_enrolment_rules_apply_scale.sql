-- Hand-written: drizzle-kit does not generate functions. The function of 0016 with another way to
-- find the rows for "back" and "gone": both could take time with the square of the people.
-- Makes "enrolments" say what the rules say, for the given people and courses (NULL: all of them).
-- One statement whatever the number of people. A row is written only when it changes, so a second
-- run writes no enrolment. A row made by hand is never removed, and nothing is ever deleted.
-- A removed row is left as "by hand": a writer that does not know the column may bring it back,
-- and what it brings back must stay. Planned afresh each call, so a NULL scope costs nothing.
CREATE OR REPLACE FUNCTION "enrolment_rules_apply"("p_organisation" uuid, "p_users" uuid[], "p_courses" uuid[])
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
  ), "compared" AS MATERIALIZED (
    -- Every enrolment a rule may bring back or take away, beside whether a rule wants it. A full
    -- join cannot be planned as a nested loop, which compares every person with every other when
    -- Postgres expects a few rows and there are thousands. Any condition on this join can turn it
    -- into a join that can be: they go where the rows are read, below.
    SELECT s."id", s."removed_at" IS NOT NULL AS "is_removed", w."user_id" IS NOT NULL AS "is_wanted"
    FROM (
      SELECT e."id", e."user_id", e."course_id", e."removed_at" FROM "public"."enrolments" e
      WHERE e."organisation_id" = "p_organisation" AND (e."removed_at" IS NOT NULL OR NOT e."by_hand")
        AND ("p_users" IS NULL OR e."user_id" = ANY ("p_users"))
        AND ("p_courses" IS NULL OR e."course_id" = ANY ("p_courses"))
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
    WHERE e."id" = ANY (
        ARRAY(SELECT c."id" FROM "compared" c WHERE NOT c."is_removed" AND NOT c."is_wanted"))
      -- Not IS NULL: that would let Postgres read an index of all who stand, and search the list
      -- of ids for each of them.
      AND num_nulls(e."removed_at") = 1 AND NOT e."by_hand"
    RETURNING 1
  )
  SELECT (SELECT count(*) FROM "added"), (SELECT count(*) FROM "back"), (SELECT count(*) FROM "gone")
  INTO "enrolled", "restored", "removed";
  RETURN NEXT;
END $$;
