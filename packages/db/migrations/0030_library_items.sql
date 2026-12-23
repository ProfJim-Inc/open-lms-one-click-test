CREATE TABLE "library_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organisation_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"title" text NOT NULL,
	"description" text,
	"content_url" text NOT NULL,
	"duration_seconds" integer,
	"completion_rule" text NOT NULL,
	"completion_percent" integer,
	"launch_target_id" text,
	"thumbnail_url" text,
	"added_by" uuid,
	"archived_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "library_items_id_organisation_id_unique" UNIQUE("id","organisation_id"),
	CONSTRAINT "library_items_title_length" CHECK (char_length("library_items"."title") between 1 and 200),
	CONSTRAINT "library_items_description_length" CHECK (char_length("library_items"."description") <= 500),
	CONSTRAINT "library_items_kind_known" CHECK ("library_items"."kind" in ('link', 'video', 'coach', 'roleplay')),
	CONSTRAINT "library_items_content_url_http" CHECK ("library_items"."content_url" ~ '^https?://' and char_length("library_items"."content_url") <= 2048),
	CONSTRAINT "library_items_thumbnail_url_http" CHECK ("library_items"."thumbnail_url" ~ '^https?://' and char_length("library_items"."thumbnail_url") <= 2048),
	CONSTRAINT "library_items_duration_in_range" CHECK ("library_items"."duration_seconds" between 1 and 86400),
	CONSTRAINT "library_items_rule_fits_kind" CHECK (("library_items"."kind" = 'link' and "library_items"."completion_rule" in ('on_open', 'on_confirm')
      and "library_items"."content_url" is not null and "library_items"."duration_seconds" is null and "library_items"."completion_percent" is null)
    or ("library_items"."kind" = 'video' and "library_items"."completion_rule" = 'watched_share'
      and "library_items"."content_url" is not null and "library_items"."completion_percent" is not null and "library_items"."completion_percent" between 1 and 100)
    or ("library_items"."kind" in ('coach', 'roleplay') and "library_items"."completion_rule" = 'on_result'
      and "library_items"."content_url" is not null and "library_items"."content_url" !~ '[?#]'
      and "library_items"."duration_seconds" is null and "library_items"."completion_percent" is null)
    or ("library_items"."kind" in ('scorm', 'cmi5') and "library_items"."completion_rule" = 'content_reports'
      and "library_items"."content_url" is null and "library_items"."duration_seconds" is null and "library_items"."completion_percent" is null)),
	CONSTRAINT "library_items_launch_target_fits_kind" CHECK (("library_items"."launch_target_id" is not null) = ("library_items"."kind" in ('coach', 'roleplay'))),
	CONSTRAINT "library_items_launch_target_plain" CHECK ("library_items"."launch_target_id" ~ '^[A-Za-z0-9_-]{1,128}$')
);
--> statement-breakpoint
ALTER TABLE "course_items" ADD COLUMN "library_item_id" uuid;--> statement-breakpoint
ALTER TABLE "library_items" ADD CONSTRAINT "library_items_organisation_id_organisations_id_fk" FOREIGN KEY ("organisation_id") REFERENCES "public"."organisations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "library_items" ADD CONSTRAINT "library_items_added_by_users_id_fk" FOREIGN KEY ("added_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "library_items_org_newest" ON "library_items" USING btree ("organisation_id","created_at" DESC NULLS FIRST,"id" DESC NULLS FIRST);--> statement-breakpoint
CREATE INDEX "library_items_added_by" ON "library_items" USING btree ("added_by");--> statement-breakpoint
ALTER TABLE "course_items" ADD CONSTRAINT "course_items_library_item_organisation_fk" FOREIGN KEY ("library_item_id","organisation_id") REFERENCES "public"."library_items"("id","organisation_id") ON DELETE set null ("library_item_id") ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "course_items_library_item" ON "course_items" USING btree ("library_item_id","course_id") WHERE "course_items"."library_item_id" is not null;