CREATE TABLE "attempts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organisation_id" uuid NOT NULL,
	"enrolment_id" uuid NOT NULL,
	"number" integer DEFAULT 1 NOT NULL,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_activity_at" timestamp with time zone DEFAULT now() NOT NULL,
	"progress" double precision DEFAULT 0 NOT NULL,
	"time_spent_seconds" double precision DEFAULT 0 NOT NULL,
	"state" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"completed_at" timestamp with time zone,
	CONSTRAINT "attempts_enrolment_number_unique" UNIQUE("enrolment_id","number"),
	CONSTRAINT "attempts_id_organisation_id_unique" UNIQUE("id","organisation_id"),
	CONSTRAINT "attempts_number_positive" CHECK ("attempts"."number" >= 1),
	CONSTRAINT "attempts_progress_is_a_share" CHECK ("attempts"."progress" between 0 and 1),
	CONSTRAINT "attempts_time_spent_not_negative" CHECK ("attempts"."time_spent_seconds" >= 0)
);
--> statement-breakpoint
-- Progress reports rewrite a row many times; spare room keeps each rewrite on its page.
ALTER TABLE "attempts" SET (fillfactor = 85);--> statement-breakpoint
ALTER TABLE "enrolments" DROP CONSTRAINT "enrolments_course_id_courses_id_fk";
--> statement-breakpoint
ALTER TABLE "enrolments" DROP CONSTRAINT "enrolments_course_organisation_fk";
--> statement-breakpoint
ALTER TABLE "courses" ADD COLUMN "description" text;--> statement-breakpoint
ALTER TABLE "courses" ADD COLUMN "kind" text;--> statement-breakpoint
ALTER TABLE "courses" ADD COLUMN "content_url" text;--> statement-breakpoint
ALTER TABLE "courses" ADD COLUMN "duration_seconds" integer;--> statement-breakpoint
ALTER TABLE "courses" ADD COLUMN "completion_rule" text;--> statement-breakpoint
ALTER TABLE "courses" ADD COLUMN "completion_percent" integer;--> statement-breakpoint
ALTER TABLE "courses" ADD COLUMN "updated_at" timestamp with time zone DEFAULT now() NOT NULL;--> statement-breakpoint
ALTER TABLE "enrolments" ADD COLUMN "removed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "attempts" ADD CONSTRAINT "attempts_organisation_id_organisations_id_fk" FOREIGN KEY ("organisation_id") REFERENCES "public"."organisations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "enrolments" ADD CONSTRAINT "enrolments_id_organisation_id_unique" UNIQUE("id","organisation_id");--> statement-breakpoint
ALTER TABLE "attempts" ADD CONSTRAINT "attempts_enrolment_organisation_fk" FOREIGN KEY ("enrolment_id","organisation_id") REFERENCES "public"."enrolments"("id","organisation_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "enrolments" ADD CONSTRAINT "enrolments_course_id_courses_id_fk" FOREIGN KEY ("course_id") REFERENCES "public"."courses"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "enrolments" ADD CONSTRAINT "enrolments_course_organisation_fk" FOREIGN KEY ("course_id","organisation_id") REFERENCES "public"."courses"("id","organisation_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
-- Rows from before this migration: titles had no limit, and a published course had nothing to open.
UPDATE "courses" SET "title" = left(coalesce(nullif("title", ''), 'Untitled'), 200) WHERE char_length("title") NOT BETWEEN 1 AND 200;--> statement-breakpoint
UPDATE "courses" SET "published" = false WHERE "published";--> statement-breakpoint
CREATE INDEX "courses_org_title" ON "courses" USING btree ("organisation_id",lower("title"),"id");--> statement-breakpoint
CREATE INDEX "enrolments_user_enrolled" ON "enrolments" USING btree ("user_id","created_at","id");--> statement-breakpoint
CREATE INDEX "enrolments_course_enrolled" ON "enrolments" USING btree ("course_id","created_at","id");--> statement-breakpoint
ALTER TABLE "courses" ADD CONSTRAINT "courses_title_length" CHECK (char_length("courses"."title") between 1 and 200);--> statement-breakpoint
ALTER TABLE "courses" ADD CONSTRAINT "courses_kind_known" CHECK ("courses"."kind" in ('link', 'video'));--> statement-breakpoint
ALTER TABLE "courses" ADD CONSTRAINT "courses_content_all_or_none" CHECK (("courses"."kind" is null) = ("courses"."completion_rule" is null) and ("courses"."kind" is not null or "courses"."content_url" is null));--> statement-breakpoint
ALTER TABLE "courses" ADD CONSTRAINT "courses_rule_fits_kind" CHECK ("courses"."kind" is null
        or ("courses"."kind" = 'link' and "courses"."completion_rule" in ('on_open', 'on_confirm')
          and "courses"."content_url" is not null and "courses"."duration_seconds" is null and "courses"."completion_percent" is null)
        or ("courses"."kind" = 'video' and "courses"."completion_rule" = 'watched_share'
          and "courses"."content_url" is not null and "courses"."completion_percent" is not null and "courses"."completion_percent" between 1 and 100));--> statement-breakpoint
ALTER TABLE "courses" ADD CONSTRAINT "courses_content_url_http" CHECK ("courses"."content_url" ~ '^https?://' and char_length("courses"."content_url") <= 2048);--> statement-breakpoint
ALTER TABLE "courses" ADD CONSTRAINT "courses_duration_in_range" CHECK ("courses"."duration_seconds" between 1 and 86400);--> statement-breakpoint
ALTER TABLE "courses" ADD CONSTRAINT "courses_published_is_launchable" CHECK (not "courses"."published" or ("courses"."kind" is not null
        and ("courses"."kind" <> 'video' or "courses"."duration_seconds" is not null)));