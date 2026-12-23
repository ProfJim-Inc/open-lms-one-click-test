CREATE TABLE "videos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organisation_id" uuid NOT NULL,
	"course_id" uuid,
	"uploaded_by" uuid,
	"state" text DEFAULT 'uploading' NOT NULL,
	"storage_key" text NOT NULL,
	"storage_upload_id" text,
	"file_name" text NOT NULL,
	"byte_size" bigint NOT NULL,
	"part_size" integer NOT NULL,
	"content_type" text,
	"codecs" text,
	"duration_seconds" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"ready_at" timestamp with time zone,
	CONSTRAINT "videos_storage_key_unique" UNIQUE("storage_key"),
	CONSTRAINT "videos_id_organisation_id_unique" UNIQUE("id","organisation_id"),
	CONSTRAINT "videos_state_known" CHECK ("videos"."state" in ('uploading', 'completing', 'ready', 'deleting')),
	CONSTRAINT "videos_type_known" CHECK ("videos"."content_type" in ('video/mp4', 'video/webm')),
	CONSTRAINT "videos_file_name_length" CHECK (char_length("videos"."file_name") between 1 and 255),
	CONSTRAINT "videos_byte_size_positive" CHECK ("videos"."byte_size" >= 1),
	CONSTRAINT "videos_part_size_s3" CHECK ("videos"."part_size" >= 5242880),
	CONSTRAINT "videos_duration_in_range" CHECK ("videos"."duration_seconds" between 1 and 86400),
	CONSTRAINT "videos_ready_is_known" CHECK ("videos"."state" <> 'ready' or ("videos"."content_type" is not null
        and "videos"."duration_seconds" is not null and "videos"."ready_at" is not null))
);
--> statement-breakpoint
CREATE TABLE "video_playback_grants" (
	"token_hash" text PRIMARY KEY NOT NULL,
	"organisation_id" uuid NOT NULL,
	"attempt_id" uuid NOT NULL,
	"video_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	CONSTRAINT "video_playback_grants_hash_hex" CHECK ("video_playback_grants"."token_hash" ~ '^[0-9a-f]{64}$')
);
--> statement-breakpoint
ALTER TABLE "courses" DROP CONSTRAINT "courses_content_all_or_none";--> statement-breakpoint
ALTER TABLE "courses" DROP CONSTRAINT "courses_rule_fits_kind";--> statement-breakpoint
ALTER TABLE "courses" ADD COLUMN "video_id" uuid;--> statement-breakpoint
ALTER TABLE "videos" ADD CONSTRAINT "videos_organisation_id_organisations_id_fk" FOREIGN KEY ("organisation_id") REFERENCES "public"."organisations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "videos" ADD CONSTRAINT "videos_course_id_courses_id_fk" FOREIGN KEY ("course_id") REFERENCES "public"."courses"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "videos" ADD CONSTRAINT "videos_uploaded_by_users_id_fk" FOREIGN KEY ("uploaded_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "video_playback_grants" ADD CONSTRAINT "video_playback_grants_organisation_id_organisations_id_fk" FOREIGN KEY ("organisation_id") REFERENCES "public"."organisations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "video_playback_grants" ADD CONSTRAINT "video_playback_grants_attempt_fk" FOREIGN KEY ("attempt_id","organisation_id") REFERENCES "public"."attempts"("id","organisation_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "video_playback_grants" ADD CONSTRAINT "video_playback_grants_video_fk" FOREIGN KEY ("video_id","organisation_id") REFERENCES "public"."videos"("id","organisation_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "videos_course" ON "videos" USING btree ("course_id");--> statement-breakpoint
CREATE INDEX "videos_state_expires" ON "videos" USING btree ("state","expires_at");--> statement-breakpoint
CREATE INDEX "video_playback_grants_expires" ON "video_playback_grants" USING btree ("expires_at");--> statement-breakpoint
ALTER TABLE "courses" ADD CONSTRAINT "courses_video_organisation_fk" FOREIGN KEY ("video_id","organisation_id") REFERENCES "public"."videos"("id","organisation_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "courses" ADD CONSTRAINT "courses_content_all_or_none" CHECK (("courses"."kind" is null) = ("courses"."completion_rule" is null)
        and ("courses"."kind" is not null or ("courses"."content_url" is null and "courses"."video_id" is null)));--> statement-breakpoint
ALTER TABLE "courses" ADD CONSTRAINT "courses_rule_fits_kind" CHECK ("courses"."kind" is null
        or ("courses"."kind" = 'link' and "courses"."completion_rule" in ('on_open', 'on_confirm')
          and "courses"."content_url" is not null and "courses"."video_id" is null
          and "courses"."duration_seconds" is null and "courses"."completion_percent" is null)
        or ("courses"."kind" = 'video' and "courses"."completion_rule" = 'watched_share'
          and ("courses"."content_url" is null) <> ("courses"."video_id" is null)
          and "courses"."completion_percent" is not null and "courses"."completion_percent" between 1 and 100)
        or ("courses"."kind" in ('coach', 'roleplay') and "courses"."completion_rule" = 'on_result'
          and "courses"."content_url" is not null and "courses"."content_url" !~ '[?#]' and "courses"."video_id" is null
          and "courses"."duration_seconds" is null and "courses"."completion_percent" is null)
        or ("courses"."kind" in ('scorm', 'cmi5') and "courses"."completion_rule" = 'content_reports'
          and "courses"."content_url" is null and "courses"."video_id" is null
          and "courses"."duration_seconds" is null and "courses"."completion_percent" is null)
        or ("courses"."kind" = 'lti' and "courses"."completion_rule" = 'tool_reports'
          and "courses"."content_url" is not null and "courses"."video_id" is null
          and "courses"."duration_seconds" is null and "courses"."completion_percent" is null));