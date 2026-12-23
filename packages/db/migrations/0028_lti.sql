CREATE TABLE "lti_platform_keys" (
	"kid" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"public_jwk" jsonb NOT NULL,
	"sealed_private_key" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"signs_from" timestamp with time zone DEFAULT now() NOT NULL,
	"signs_until" timestamp with time zone,
	"published_until" timestamp with time zone,
	CONSTRAINT "lti_platform_keys_sealed" CHECK ("lti_platform_keys"."sealed_private_key" ~ '^v1\.'),
	CONSTRAINT "lti_platform_keys_order" CHECK ("lti_platform_keys"."signs_until" is null or ("lti_platform_keys"."signs_until" >= "lti_platform_keys"."signs_from"
        and "lti_platform_keys"."published_until" is not null and "lti_platform_keys"."published_until" >= "lti_platform_keys"."signs_until"))
);
--> statement-breakpoint
CREATE TABLE "lti_subjects" (
	"tool_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"organisation_id" uuid NOT NULL,
	"subject" uuid DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "lti_subjects_pk" PRIMARY KEY("tool_id","user_id")
);
--> statement-breakpoint
CREATE TABLE "lti_tools" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organisation_id" uuid NOT NULL,
	"name" text NOT NULL,
	"client_id" uuid DEFAULT gen_random_uuid() NOT NULL,
	"deployment_id" uuid DEFAULT gen_random_uuid() NOT NULL,
	"login_url" text NOT NULL,
	"redirect_uris" text[] NOT NULL,
	"jwks_url" text,
	"public_jwk" jsonb,
	"target_link_uri" text NOT NULL,
	"custom" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"allowed_fields" text[] DEFAULT '{}' NOT NULL,
	"removed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "lti_tools_id_organisation_id_unique" UNIQUE("id","organisation_id"),
	CONSTRAINT "lti_tools_name_length" CHECK (char_length("lti_tools"."name") between 1 and 200),
	CONSTRAINT "lti_tools_login_url" CHECK ("login_url" ~ '^https?://[^\s]+$'),
	CONSTRAINT "lti_tools_target_link_uri" CHECK ("target_link_uri" ~ '^https?://[^\s]+$'),
	CONSTRAINT "lti_tools_jwks_url" CHECK ("jwks_url" ~ '^https?://[^\s]+$'),
	CONSTRAINT "lti_tools_redirect_uris" CHECK (cardinality("lti_tools"."redirect_uris") between 1 and 10 and array_position("lti_tools"."redirect_uris", null) is null),
	CONSTRAINT "lti_tools_one_key_source" CHECK (("lti_tools"."jwks_url" is null) <> ("lti_tools"."public_jwk" is null)),
	CONSTRAINT "lti_tools_allowed_fields" CHECK ("lti_tools"."allowed_fields" <@ array['name', 'email', 'roles']::text[] and cardinality(array_positions("allowed_fields", 'name')) <= 1 and cardinality(array_positions("allowed_fields", 'email')) <= 1 and cardinality(array_positions("allowed_fields", 'roles')) <= 1),
	CONSTRAINT "lti_tools_custom_object" CHECK (jsonb_typeof("lti_tools"."custom") = 'object')
);
--> statement-breakpoint
CREATE TABLE "lti_access_tokens" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organisation_id" uuid NOT NULL,
	"tool_id" uuid NOT NULL,
	"token_hash" text NOT NULL,
	"scopes" text[] NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	CONSTRAINT "lti_access_tokens_sha256" CHECK ("token_hash" ~ '^[0-9a-f]{64}$')
);
--> statement-breakpoint
CREATE TABLE "lti_assertions" (
	"tool_id" uuid NOT NULL,
	"jti" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	CONSTRAINT "lti_assertions_pk" PRIMARY KEY("tool_id","jti")
);
--> statement-breakpoint
CREATE TABLE "lti_launches" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organisation_id" uuid NOT NULL,
	"tool_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"course_id" uuid NOT NULL,
	"attempt_id" uuid NOT NULL,
	"start_hash" text NOT NULL,
	"bind_hash" text,
	"target_link_uri" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"started_at" timestamp with time zone,
	"authenticated_at" timestamp with time zone,
	"expires_at" timestamp with time zone NOT NULL,
	CONSTRAINT "lti_launches_start_hash" CHECK ("start_hash" ~ '^[0-9a-f]{64}$'),
	CONSTRAINT "lti_launches_bind_hash" CHECK ("bind_hash" ~ '^[0-9a-f]{64}$'),
	CONSTRAINT "lti_launches_steps" CHECK ("lti_launches"."authenticated_at" is null or "lti_launches"."started_at" is not null)
);
--> statement-breakpoint
CREATE TABLE "lti_line_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organisation_id" uuid NOT NULL,
	"tool_id" uuid NOT NULL,
	"course_id" uuid NOT NULL,
	"score_maximum" double precision DEFAULT 100 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "lti_line_items_id_organisation_id_unique" UNIQUE("id","organisation_id"),
	CONSTRAINT "lti_line_items_maximum_positive" CHECK ("lti_line_items"."score_maximum" > 0)
);
--> statement-breakpoint
CREATE TABLE "lti_results" (
	"line_item_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"organisation_id" uuid NOT NULL,
	"attempt_id" uuid NOT NULL,
	"score_given" double precision,
	"score_maximum" double precision,
	"comment" text,
	"activity_progress" text NOT NULL,
	"grading_progress" text NOT NULL,
	"scored_at" timestamp (6) with time zone NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "lti_results_pk" PRIMARY KEY("line_item_id","user_id"),
	CONSTRAINT "lti_results_comment_length" CHECK (char_length("lti_results"."comment") <= 4000),
	CONSTRAINT "lti_results_score_needs_maximum" CHECK ("lti_results"."score_given" is null or "lti_results"."score_maximum" > 0)
);
--> statement-breakpoint
ALTER TABLE "courses" DROP CONSTRAINT "courses_kind_known";--> statement-breakpoint
ALTER TABLE "courses" DROP CONSTRAINT "courses_rule_fits_kind";--> statement-breakpoint
ALTER TABLE "courses" ADD COLUMN "lti_tool_id" uuid;--> statement-breakpoint
ALTER TABLE "lti_subjects" ADD CONSTRAINT "lti_subjects_tool_fk" FOREIGN KEY ("tool_id","organisation_id") REFERENCES "public"."lti_tools"("id","organisation_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lti_subjects" ADD CONSTRAINT "lti_subjects_user_fk" FOREIGN KEY ("user_id","organisation_id") REFERENCES "public"."users"("id","organisation_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lti_tools" ADD CONSTRAINT "lti_tools_organisation_id_organisations_id_fk" FOREIGN KEY ("organisation_id") REFERENCES "public"."organisations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lti_access_tokens" ADD CONSTRAINT "lti_access_tokens_tool_fk" FOREIGN KEY ("tool_id","organisation_id") REFERENCES "public"."lti_tools"("id","organisation_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lti_assertions" ADD CONSTRAINT "lti_assertions_tool_id_lti_tools_id_fk" FOREIGN KEY ("tool_id") REFERENCES "public"."lti_tools"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lti_launches" ADD CONSTRAINT "lti_launches_tool_fk" FOREIGN KEY ("tool_id","organisation_id") REFERENCES "public"."lti_tools"("id","organisation_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lti_launches" ADD CONSTRAINT "lti_launches_user_fk" FOREIGN KEY ("user_id","organisation_id") REFERENCES "public"."users"("id","organisation_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lti_launches" ADD CONSTRAINT "lti_launches_course_fk" FOREIGN KEY ("course_id","organisation_id") REFERENCES "public"."courses"("id","organisation_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lti_launches" ADD CONSTRAINT "lti_launches_attempt_fk" FOREIGN KEY ("attempt_id","organisation_id") REFERENCES "public"."attempts"("id","organisation_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lti_line_items" ADD CONSTRAINT "lti_line_items_organisation_id_organisations_id_fk" FOREIGN KEY ("organisation_id") REFERENCES "public"."organisations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lti_line_items" ADD CONSTRAINT "lti_line_items_course_id_courses_id_fk" FOREIGN KEY ("course_id") REFERENCES "public"."courses"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lti_line_items" ADD CONSTRAINT "lti_line_items_tool_fk" FOREIGN KEY ("tool_id","organisation_id") REFERENCES "public"."lti_tools"("id","organisation_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lti_results" ADD CONSTRAINT "lti_results_line_item_fk" FOREIGN KEY ("line_item_id","organisation_id") REFERENCES "public"."lti_line_items"("id","organisation_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lti_results" ADD CONSTRAINT "lti_results_user_fk" FOREIGN KEY ("user_id","organisation_id") REFERENCES "public"."users"("id","organisation_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lti_results" ADD CONSTRAINT "lti_results_attempt_fk" FOREIGN KEY ("attempt_id","organisation_id") REFERENCES "public"."attempts"("id","organisation_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "lti_platform_keys_one_current" ON "lti_platform_keys" USING btree ((true)) WHERE "lti_platform_keys"."signs_until" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "lti_subjects_tool_subject" ON "lti_subjects" USING btree ("tool_id","subject");--> statement-breakpoint
CREATE INDEX "lti_subjects_user" ON "lti_subjects" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "lti_tools_client_id" ON "lti_tools" USING btree ("client_id");--> statement-breakpoint
CREATE INDEX "lti_tools_org_name" ON "lti_tools" USING btree ("organisation_id",lower("name"),"id");--> statement-breakpoint
CREATE UNIQUE INDEX "lti_access_tokens_hash" ON "lti_access_tokens" USING btree ("token_hash");--> statement-breakpoint
CREATE INDEX "lti_access_tokens_expires" ON "lti_access_tokens" USING btree ("expires_at");--> statement-breakpoint
CREATE INDEX "lti_access_tokens_tool_created" ON "lti_access_tokens" USING btree ("tool_id","created_at");--> statement-breakpoint
CREATE INDEX "lti_assertions_expires" ON "lti_assertions" USING btree ("expires_at");--> statement-breakpoint
CREATE INDEX "lti_launches_expires" ON "lti_launches" USING btree ("expires_at");--> statement-breakpoint
CREATE INDEX "lti_launches_user" ON "lti_launches" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "lti_launches_course" ON "lti_launches" USING btree ("course_id");--> statement-breakpoint
CREATE INDEX "lti_launches_attempt" ON "lti_launches" USING btree ("attempt_id");--> statement-breakpoint
CREATE UNIQUE INDEX "lti_line_items_tool_course" ON "lti_line_items" USING btree ("tool_id","course_id");--> statement-breakpoint
CREATE INDEX "lti_line_items_course" ON "lti_line_items" USING btree ("course_id");--> statement-breakpoint
CREATE INDEX "lti_results_user" ON "lti_results" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "lti_results_attempt" ON "lti_results" USING btree ("attempt_id");--> statement-breakpoint
ALTER TABLE "courses" ADD CONSTRAINT "courses_lti_tool_fk" FOREIGN KEY ("lti_tool_id","organisation_id") REFERENCES "public"."lti_tools"("id","organisation_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "courses_lti_tool" ON "courses" USING btree ("lti_tool_id");--> statement-breakpoint
ALTER TABLE "courses" ADD CONSTRAINT "courses_lti_tool_fits_kind" CHECK (coalesce("courses"."kind" = 'lti', false) = ("courses"."lti_tool_id" is not null));--> statement-breakpoint
ALTER TABLE "courses" ADD CONSTRAINT "courses_kind_known" CHECK ("courses"."kind" in ('link', 'video', 'coach', 'roleplay', 'scorm', 'cmi5', 'lti'));--> statement-breakpoint
ALTER TABLE "courses" ADD CONSTRAINT "courses_rule_fits_kind" CHECK ("courses"."kind" is null
        or ("courses"."kind" = 'link' and "courses"."completion_rule" in ('on_open', 'on_confirm')
          and "courses"."content_url" is not null and "courses"."duration_seconds" is null and "courses"."completion_percent" is null)
        or ("courses"."kind" = 'video' and "courses"."completion_rule" = 'watched_share'
          and "courses"."content_url" is not null and "courses"."completion_percent" is not null and "courses"."completion_percent" between 1 and 100)
        or ("courses"."kind" in ('coach', 'roleplay') and "courses"."completion_rule" = 'on_result'
          and "courses"."content_url" is not null and "courses"."content_url" !~ '[?#]'
          and "courses"."duration_seconds" is null and "courses"."completion_percent" is null)
        or ("courses"."kind" in ('scorm', 'cmi5') and "courses"."completion_rule" = 'content_reports'
          and "courses"."content_url" is null and "courses"."duration_seconds" is null and "courses"."completion_percent" is null)
        or ("courses"."kind" = 'lti' and "courses"."completion_rule" = 'tool_reports'
          and "courses"."content_url" is not null and "courses"."duration_seconds" is null and "courses"."completion_percent" is null));