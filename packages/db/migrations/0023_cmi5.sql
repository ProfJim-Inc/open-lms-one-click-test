CREATE TABLE "cmi5_launches" (
	"id" uuid PRIMARY KEY NOT NULL,
	"registration_id" uuid NOT NULL,
	"token_hash" text NOT NULL,
	"grant_id" text NOT NULL,
	"grant" json NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	CONSTRAINT "cmi5_launches_token_hash_unique" UNIQUE("token_hash"),
	CONSTRAINT "cmi5_launches_grant_id_unique" UNIQUE("grant_id"),
	CONSTRAINT "cmi5_launches_sha256" CHECK ("cmi5_launches"."token_hash" ~ '^[0-9a-f]{64}$')
);
--> statement-breakpoint
CREATE TABLE "cmi5_package_files" (
	"package_id" uuid NOT NULL,
	"path_key" text NOT NULL,
	"path" text NOT NULL,
	"size" bigint NOT NULL,
	"content_type" text NOT NULL,
	CONSTRAINT "cmi5_package_files_package_id_path_key_pk" PRIMARY KEY("package_id","path_key")
);
--> statement-breakpoint
CREATE TABLE "cmi5_packages" (
	"id" uuid PRIMARY KEY NOT NULL,
	"organisation_id" uuid NOT NULL,
	"course_id" uuid NOT NULL,
	"version" integer NOT NULL,
	"title" text NOT NULL,
	"structure" json NOT NULL,
	"warnings" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"file_count" integer NOT NULL,
	"total_bytes" bigint NOT NULL,
	"storage_prefix" text NOT NULL,
	"uploaded_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "cmi5_packages_course_version_unique" UNIQUE("course_id","version"),
	CONSTRAINT "cmi5_packages_id_organisation_id_unique" UNIQUE("id","organisation_id"),
	CONSTRAINT "cmi5_packages_version_positive" CHECK ("cmi5_packages"."version" >= 1)
);
--> statement-breakpoint
CREATE TABLE "cmi5_registrations" (
	"id" uuid PRIMARY KEY NOT NULL,
	"attempt_id" uuid NOT NULL,
	"organisation_id" uuid NOT NULL,
	"package_id" uuid NOT NULL,
	"record" json NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "cmi5_registrations_attempt_unique" UNIQUE("attempt_id"),
	CONSTRAINT "cmi5_registrations_id_organisation_id_unique" UNIQUE("id","organisation_id")
);
--> statement-breakpoint
CREATE TABLE "xapi_documents" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"registration_id" uuid,
	"document_id" text NOT NULL,
	"content" "bytea" NOT NULL,
	"content_type" text NOT NULL,
	"etag" text NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "xapi_documents_owner_document_unique" UNIQUE NULLS NOT DISTINCT("user_id","registration_id","document_id"),
	CONSTRAINT "xapi_documents_id_length" CHECK (char_length("xapi_documents"."document_id") between 1 and 255)
);
--> statement-breakpoint
CREATE TABLE "xapi_statements" (
	"organisation_id" uuid NOT NULL,
	"id" uuid NOT NULL,
	"registration_id" uuid NOT NULL,
	"statement" json NOT NULL,
	"stored_at" timestamp with time zone NOT NULL,
	CONSTRAINT "xapi_statements_organisation_id_id_pk" PRIMARY KEY("organisation_id","id")
);
--> statement-breakpoint
ALTER TABLE "courses" DROP CONSTRAINT "courses_kind_known";--> statement-breakpoint
ALTER TABLE "courses" DROP CONSTRAINT "courses_rule_fits_kind";--> statement-breakpoint
ALTER TABLE "cmi5_launches" ADD CONSTRAINT "cmi5_launches_registration_id_cmi5_registrations_id_fk" FOREIGN KEY ("registration_id") REFERENCES "public"."cmi5_registrations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cmi5_package_files" ADD CONSTRAINT "cmi5_package_files_package_id_cmi5_packages_id_fk" FOREIGN KEY ("package_id") REFERENCES "public"."cmi5_packages"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cmi5_packages" ADD CONSTRAINT "cmi5_packages_organisation_id_organisations_id_fk" FOREIGN KEY ("organisation_id") REFERENCES "public"."organisations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cmi5_packages" ADD CONSTRAINT "cmi5_packages_uploaded_by_users_id_fk" FOREIGN KEY ("uploaded_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cmi5_packages" ADD CONSTRAINT "cmi5_packages_course_organisation_fk" FOREIGN KEY ("course_id","organisation_id") REFERENCES "public"."courses"("id","organisation_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cmi5_registrations" ADD CONSTRAINT "cmi5_registrations_attempt_organisation_fk" FOREIGN KEY ("attempt_id","organisation_id") REFERENCES "public"."attempts"("id","organisation_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cmi5_registrations" ADD CONSTRAINT "cmi5_registrations_package_organisation_fk" FOREIGN KEY ("package_id","organisation_id") REFERENCES "public"."cmi5_packages"("id","organisation_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "xapi_documents" ADD CONSTRAINT "xapi_documents_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "xapi_documents" ADD CONSTRAINT "xapi_documents_registration_id_cmi5_registrations_id_fk" FOREIGN KEY ("registration_id") REFERENCES "public"."cmi5_registrations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "xapi_statements" ADD CONSTRAINT "xapi_statements_registration_organisation_fk" FOREIGN KEY ("registration_id","organisation_id") REFERENCES "public"."cmi5_registrations"("id","organisation_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "cmi5_launches_registration" ON "cmi5_launches" USING btree ("registration_id");--> statement-breakpoint
CREATE INDEX "cmi5_packages_uploaded_by" ON "cmi5_packages" USING btree ("uploaded_by");--> statement-breakpoint
CREATE INDEX "cmi5_registrations_package" ON "cmi5_registrations" USING btree ("package_id");--> statement-breakpoint
CREATE INDEX "xapi_documents_registration" ON "xapi_documents" USING btree ("registration_id");--> statement-breakpoint
CREATE INDEX "xapi_statements_registration" ON "xapi_statements" USING btree ("registration_id","stored_at");--> statement-breakpoint
ALTER TABLE "courses" ADD CONSTRAINT "courses_kind_known" CHECK ("courses"."kind" in ('link', 'video', 'coach', 'roleplay', 'scorm', 'cmi5'));--> statement-breakpoint
ALTER TABLE "courses" ADD CONSTRAINT "courses_rule_fits_kind" CHECK ("courses"."kind" is null
        or ("courses"."kind" = 'link' and "courses"."completion_rule" in ('on_open', 'on_confirm')
          and "courses"."content_url" is not null and "courses"."duration_seconds" is null and "courses"."completion_percent" is null)
        or ("courses"."kind" = 'video' and "courses"."completion_rule" = 'watched_share'
          and "courses"."content_url" is not null and "courses"."completion_percent" is not null and "courses"."completion_percent" between 1 and 100)
        or ("courses"."kind" in ('coach', 'roleplay') and "courses"."completion_rule" = 'on_result'
          and "courses"."content_url" is not null and "courses"."content_url" !~ '[?#]'
          and "courses"."duration_seconds" is null and "courses"."completion_percent" is null)
        or ("courses"."kind" in ('scorm', 'cmi5') and "courses"."completion_rule" = 'content_reports'
          and "courses"."content_url" is null and "courses"."duration_seconds" is null and "courses"."completion_percent" is null));