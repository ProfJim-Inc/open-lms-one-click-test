CREATE TABLE "course_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organisation_id" uuid NOT NULL,
	"course_id" uuid NOT NULL,
	"module_id" uuid,
	"kind" text NOT NULL,
	"title" text NOT NULL,
	"description" text,
	"position" integer NOT NULL,
	"content_url" text,
	"duration_seconds" integer,
	"completion_rule" text NOT NULL,
	"completion_percent" integer,
	"launch_target_id" text,
	"removed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "course_items_id_organisation_id_unique" UNIQUE("id","organisation_id"),
	CONSTRAINT "course_items_title_length" CHECK (char_length("course_items"."title") between 1 and 200),
	CONSTRAINT "course_items_description_length" CHECK (char_length("course_items"."description") <= 500),
	CONSTRAINT "course_items_kind_known" CHECK ("course_items"."kind" in ('link', 'video', 'coach', 'roleplay', 'scorm', 'cmi5')),
	CONSTRAINT "course_items_removed_leaves" CHECK (("course_items"."removed_at" is null) = ("course_items"."module_id" is not null)),
	CONSTRAINT "course_items_position_in_range" CHECK ("course_items"."position" between 0 and 99),
	CONSTRAINT "course_items_content_url_http" CHECK ("course_items"."content_url" ~ '^https?://' and char_length("course_items"."content_url") <= 2048),
	CONSTRAINT "course_items_duration_in_range" CHECK ("course_items"."duration_seconds" between 1 and 86400),
	CONSTRAINT "course_items_rule_fits_kind" CHECK (("course_items"."kind" = 'link' and "course_items"."completion_rule" in ('on_open', 'on_confirm')
      and "course_items"."content_url" is not null and "course_items"."duration_seconds" is null and "course_items"."completion_percent" is null)
    or ("course_items"."kind" = 'video' and "course_items"."completion_rule" = 'watched_share'
      and "course_items"."content_url" is not null and "course_items"."completion_percent" is not null and "course_items"."completion_percent" between 1 and 100)
    or ("course_items"."kind" in ('coach', 'roleplay') and "course_items"."completion_rule" = 'on_result'
      and "course_items"."content_url" is not null and "course_items"."content_url" !~ '[?#]'
      and "course_items"."duration_seconds" is null and "course_items"."completion_percent" is null)
    or ("course_items"."kind" in ('scorm', 'cmi5') and "course_items"."completion_rule" = 'content_reports'
      and "course_items"."content_url" is null and "course_items"."duration_seconds" is null and "course_items"."completion_percent" is null)),
	CONSTRAINT "course_items_launch_target_fits_kind" CHECK (("course_items"."launch_target_id" is not null) = ("course_items"."kind" in ('coach', 'roleplay'))),
	CONSTRAINT "course_items_launch_target_plain" CHECK ("course_items"."launch_target_id" ~ '^[A-Za-z0-9_-]{1,128}$')
);
--> statement-breakpoint
CREATE TABLE "course_modules" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organisation_id" uuid NOT NULL,
	"course_id" uuid NOT NULL,
	"title" text NOT NULL,
	"position" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "course_modules_id_course_id_unique" UNIQUE("id","course_id"),
	CONSTRAINT "course_modules_title_length" CHECK (char_length("course_modules"."title") between 1 and 200),
	CONSTRAINT "course_modules_position_in_range" CHECK ("course_modules"."position" between 0 and 49)
);
--> statement-breakpoint
ALTER TABLE "scorm_packages" DROP CONSTRAINT "scorm_packages_course_version_unique";--> statement-breakpoint
ALTER TABLE "cmi5_packages" DROP CONSTRAINT "cmi5_packages_course_version_unique";--> statement-breakpoint
ALTER TABLE "courses" DROP CONSTRAINT "courses_published_is_launchable";--> statement-breakpoint
ALTER TABLE "courses" ADD COLUMN "has_modules" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "courses" ADD COLUMN "modules_revision" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "attempts" ADD COLUMN "item_id" uuid;--> statement-breakpoint
ALTER TABLE "scorm_packages" ADD COLUMN "item_id" uuid;--> statement-breakpoint
ALTER TABLE "cmi5_packages" ADD COLUMN "item_id" uuid;--> statement-breakpoint
ALTER TABLE "course_items" ADD CONSTRAINT "course_items_organisation_id_organisations_id_fk" FOREIGN KEY ("organisation_id") REFERENCES "public"."organisations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "course_items" ADD CONSTRAINT "course_items_course_organisation_fk" FOREIGN KEY ("course_id","organisation_id") REFERENCES "public"."courses"("id","organisation_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "course_items" ADD CONSTRAINT "course_items_module_course_fk" FOREIGN KEY ("module_id","course_id") REFERENCES "public"."course_modules"("id","course_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "course_modules" ADD CONSTRAINT "course_modules_organisation_id_organisations_id_fk" FOREIGN KEY ("organisation_id") REFERENCES "public"."organisations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "course_modules" ADD CONSTRAINT "course_modules_course_organisation_fk" FOREIGN KEY ("course_id","organisation_id") REFERENCES "public"."courses"("id","organisation_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "course_items_course_module_position" ON "course_items" USING btree ("course_id","module_id","position");--> statement-breakpoint
CREATE INDEX "course_modules_course_position" ON "course_modules" USING btree ("course_id","position");--> statement-breakpoint
ALTER TABLE "attempts" ADD CONSTRAINT "attempts_item_organisation_fk" FOREIGN KEY ("item_id","organisation_id") REFERENCES "public"."course_items"("id","organisation_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "scorm_packages" ADD CONSTRAINT "scorm_packages_item_organisation_fk" FOREIGN KEY ("item_id","organisation_id") REFERENCES "public"."course_items"("id","organisation_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cmi5_packages" ADD CONSTRAINT "cmi5_packages_item_organisation_fk" FOREIGN KEY ("item_id","organisation_id") REFERENCES "public"."course_items"("id","organisation_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "attempts_enrolment_item" ON "attempts" USING btree ("enrolment_id","item_id") WHERE "attempts"."item_id" is not null;--> statement-breakpoint
CREATE INDEX "attempts_item" ON "attempts" USING btree ("item_id") WHERE "attempts"."item_id" is not null;--> statement-breakpoint
CREATE UNIQUE INDEX "scorm_packages_course_version" ON "scorm_packages" USING btree ("course_id","version") WHERE "scorm_packages"."item_id" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "scorm_packages_item_version" ON "scorm_packages" USING btree ("item_id","version") WHERE "scorm_packages"."item_id" is not null;--> statement-breakpoint
CREATE INDEX "scorm_packages_course" ON "scorm_packages" USING btree ("course_id");--> statement-breakpoint
CREATE UNIQUE INDEX "cmi5_packages_course_version" ON "cmi5_packages" USING btree ("course_id","version") WHERE "cmi5_packages"."item_id" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "cmi5_packages_item_version" ON "cmi5_packages" USING btree ("item_id","version") WHERE "cmi5_packages"."item_id" is not null;--> statement-breakpoint
CREATE INDEX "cmi5_packages_course" ON "cmi5_packages" USING btree ("course_id");--> statement-breakpoint
ALTER TABLE "courses" ADD CONSTRAINT "courses_modules_or_content" CHECK (not "courses"."has_modules" or "courses"."kind" is null);--> statement-breakpoint
ALTER TABLE "courses" ADD CONSTRAINT "courses_published_is_launchable" CHECK (not "courses"."published" or "courses"."has_modules" or ("courses"."kind" is not null
        and ("courses"."kind" <> 'video' or "courses"."duration_seconds" is not null)));--> statement-breakpoint
ALTER TABLE "attempts" ADD CONSTRAINT "attempts_course_comes_first" CHECK ("attempts"."item_id" is null or "attempts"."number" > 1);