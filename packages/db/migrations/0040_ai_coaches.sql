CREATE TABLE "ai_coaches" (
	"organisation_id" uuid PRIMARY KEY NOT NULL,
	"is_on" boolean DEFAULT true NOT NULL,
	"name" text,
	"url" text,
	"picture_version" uuid,
	"picture_type" text,
	"picture_bytes" "bytea",
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ai_coaches_name_length" CHECK (char_length("ai_coaches"."name") between 1 and 60),
	CONSTRAINT "ai_coaches_url_is_https" CHECK ("ai_coaches"."url" like 'https://%' and length("ai_coaches"."url") <= 2048),
	CONSTRAINT "ai_coaches_picture_whole" CHECK (num_nonnulls("ai_coaches"."picture_version", "ai_coaches"."picture_type", "ai_coaches"."picture_bytes") in (0, 3)),
	CONSTRAINT "ai_coaches_picture_type_known" CHECK ("ai_coaches"."picture_type" in ('image/webp', 'image/jpeg', 'image/png')),
	CONSTRAINT "ai_coaches_picture_size" CHECK (octet_length("ai_coaches"."picture_bytes") between 1 and 614400)
);
--> statement-breakpoint
ALTER TABLE "ai_coaches" ADD CONSTRAINT "ai_coaches_organisation_id_organisations_id_fk" FOREIGN KEY ("organisation_id") REFERENCES "public"."organisations"("id") ON DELETE cascade ON UPDATE no action;