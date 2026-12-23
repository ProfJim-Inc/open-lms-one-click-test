CREATE TABLE "scorm_attempts" (
	"attempt_id" uuid PRIMARY KEY NOT NULL,
	"organisation_id" uuid NOT NULL,
	"package_id" uuid NOT NULL,
	"launch_id" uuid NOT NULL,
	"opened_at" timestamp with time zone DEFAULT now() NOT NULL,
	"base" json,
	"live" json,
	"page" integer DEFAULT 0 NOT NULL,
	"applied" integer DEFAULT 0 NOT NULL,
	"finished" boolean DEFAULT false NOT NULL,
	"seconds_before" double precision DEFAULT 0 NOT NULL,
	"unreported_seconds" double precision DEFAULT 0 NOT NULL,
	"success" text DEFAULT 'unknown' NOT NULL,
	"score_raw" double precision,
	"score_scaled" double precision,
	CONSTRAINT "scorm_attempts_applied_not_negative" CHECK ("scorm_attempts"."applied" >= 0),
	CONSTRAINT "scorm_attempts_success_known" CHECK ("scorm_attempts"."success" in ('passed', 'failed', 'unknown'))
);
--> statement-breakpoint
CREATE TABLE "scorm_launches" (
	"id" uuid PRIMARY KEY NOT NULL,
	"attempt_id" uuid NOT NULL,
	"package_id" uuid NOT NULL,
	"token_hash" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	CONSTRAINT "scorm_launches_token_hash_unique" UNIQUE("token_hash"),
	CONSTRAINT "scorm_launches_sha256" CHECK ("scorm_launches"."token_hash" ~ '^[0-9a-f]{64}$')
);
--> statement-breakpoint
CREATE TABLE "scorm_package_files" (
	"package_id" uuid NOT NULL,
	"path_key" text NOT NULL,
	"path" text NOT NULL,
	"size" bigint NOT NULL,
	"content_type" text NOT NULL,
	CONSTRAINT "scorm_package_files_package_id_path_key_pk" PRIMARY KEY("package_id","path_key")
);
--> statement-breakpoint
CREATE TABLE "scorm_packages" (
	"id" uuid PRIMARY KEY NOT NULL,
	"organisation_id" uuid NOT NULL,
	"course_id" uuid NOT NULL,
	"version" integer NOT NULL,
	"scorm_version" text NOT NULL,
	"title" text NOT NULL,
	"launch_href" text NOT NULL,
	"settings" json NOT NULL,
	"warnings" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"file_count" integer NOT NULL,
	"total_bytes" bigint NOT NULL,
	"storage_prefix" text NOT NULL,
	"uploaded_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "scorm_packages_course_version_unique" UNIQUE("course_id","version"),
	CONSTRAINT "scorm_packages_id_organisation_id_unique" UNIQUE("id","organisation_id"),
	CONSTRAINT "scorm_packages_version_positive" CHECK ("scorm_packages"."version" >= 1),
	CONSTRAINT "scorm_packages_scorm_version_known" CHECK ("scorm_packages"."scorm_version" in ('1.2', '2004'))
);
--> statement-breakpoint
ALTER TABLE "courses" DROP CONSTRAINT "courses_kind_known";--> statement-breakpoint
ALTER TABLE "courses" DROP CONSTRAINT "courses_rule_fits_kind";--> statement-breakpoint
ALTER TABLE "scorm_attempts" ADD CONSTRAINT "scorm_attempts_attempt_organisation_fk" FOREIGN KEY ("attempt_id","organisation_id") REFERENCES "public"."attempts"("id","organisation_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "scorm_attempts" ADD CONSTRAINT "scorm_attempts_package_organisation_fk" FOREIGN KEY ("package_id","organisation_id") REFERENCES "public"."scorm_packages"("id","organisation_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "scorm_launches" ADD CONSTRAINT "scorm_launches_attempt_id_scorm_attempts_attempt_id_fk" FOREIGN KEY ("attempt_id") REFERENCES "public"."scorm_attempts"("attempt_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "scorm_launches" ADD CONSTRAINT "scorm_launches_package_id_scorm_packages_id_fk" FOREIGN KEY ("package_id") REFERENCES "public"."scorm_packages"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "scorm_package_files" ADD CONSTRAINT "scorm_package_files_package_id_scorm_packages_id_fk" FOREIGN KEY ("package_id") REFERENCES "public"."scorm_packages"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "scorm_packages" ADD CONSTRAINT "scorm_packages_organisation_id_organisations_id_fk" FOREIGN KEY ("organisation_id") REFERENCES "public"."organisations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "scorm_packages" ADD CONSTRAINT "scorm_packages_uploaded_by_users_id_fk" FOREIGN KEY ("uploaded_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "scorm_packages" ADD CONSTRAINT "scorm_packages_course_organisation_fk" FOREIGN KEY ("course_id","organisation_id") REFERENCES "public"."courses"("id","organisation_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "scorm_attempts_package" ON "scorm_attempts" USING btree ("package_id");--> statement-breakpoint
CREATE INDEX "scorm_launches_attempt" ON "scorm_launches" USING btree ("attempt_id");--> statement-breakpoint
CREATE INDEX "scorm_launches_package" ON "scorm_launches" USING btree ("package_id");--> statement-breakpoint
CREATE INDEX "scorm_packages_uploaded_by" ON "scorm_packages" USING btree ("uploaded_by");--> statement-breakpoint
ALTER TABLE "courses" ADD CONSTRAINT "courses_kind_known" CHECK ("courses"."kind" in ('link', 'video', 'coach', 'roleplay', 'scorm'));--> statement-breakpoint
ALTER TABLE "courses" ADD CONSTRAINT "courses_rule_fits_kind" CHECK ("courses"."kind" is null
        or ("courses"."kind" = 'link' and "courses"."completion_rule" in ('on_open', 'on_confirm')
          and "courses"."content_url" is not null and "courses"."duration_seconds" is null and "courses"."completion_percent" is null)
        or ("courses"."kind" = 'video' and "courses"."completion_rule" = 'watched_share'
          and "courses"."content_url" is not null and "courses"."completion_percent" is not null and "courses"."completion_percent" between 1 and 100)
        or ("courses"."kind" in ('coach', 'roleplay') and "courses"."completion_rule" = 'on_result'
          and "courses"."content_url" is not null and "courses"."content_url" !~ '[?#]'
          and "courses"."duration_seconds" is null and "courses"."completion_percent" is null)
        or ("courses"."kind" = 'scorm' and "courses"."completion_rule" = 'content_reports'
          and "courses"."content_url" is null and "courses"."duration_seconds" is null and "courses"."completion_percent" is null));