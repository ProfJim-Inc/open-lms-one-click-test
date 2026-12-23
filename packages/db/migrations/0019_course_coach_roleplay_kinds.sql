ALTER TABLE "courses" DROP CONSTRAINT "courses_kind_known";--> statement-breakpoint
ALTER TABLE "courses" DROP CONSTRAINT "courses_rule_fits_kind";--> statement-breakpoint
ALTER TABLE "courses" ADD COLUMN "launch_target_id" text;--> statement-breakpoint
ALTER TABLE "courses" ADD CONSTRAINT "courses_launch_target_fits_kind" CHECK (("courses"."launch_target_id" is not null) = ("courses"."kind" is not null and "courses"."kind" in ('coach', 'roleplay')));--> statement-breakpoint
ALTER TABLE "courses" ADD CONSTRAINT "courses_launch_target_plain" CHECK ("courses"."launch_target_id" ~ '^[A-Za-z0-9_-]{1,128}$');--> statement-breakpoint
ALTER TABLE "courses" ADD CONSTRAINT "courses_kind_known" CHECK ("courses"."kind" in ('link', 'video', 'coach', 'roleplay'));--> statement-breakpoint
ALTER TABLE "courses" ADD CONSTRAINT "courses_rule_fits_kind" CHECK ("courses"."kind" is null
        or ("courses"."kind" = 'link' and "courses"."completion_rule" in ('on_open', 'on_confirm')
          and "courses"."content_url" is not null and "courses"."duration_seconds" is null and "courses"."completion_percent" is null)
        or ("courses"."kind" = 'video' and "courses"."completion_rule" = 'watched_share'
          and "courses"."content_url" is not null and "courses"."completion_percent" is not null and "courses"."completion_percent" between 1 and 100)
        or ("courses"."kind" in ('coach', 'roleplay') and "courses"."completion_rule" = 'on_result'
          and "courses"."content_url" is not null and "courses"."content_url" !~ '[?#]'
          and "courses"."duration_seconds" is null and "courses"."completion_percent" is null));