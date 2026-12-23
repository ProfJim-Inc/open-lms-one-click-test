CREATE TABLE "brand_logos" (
	"organisation_id" uuid PRIMARY KEY NOT NULL,
	"version" uuid DEFAULT gen_random_uuid() NOT NULL,
	"content_type" text NOT NULL,
	"bytes" "bytea" NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "brand_logos_content_type_known" CHECK ("brand_logos"."content_type" in ('image/webp', 'image/jpeg', 'image/png')),
	CONSTRAINT "brand_logos_size" CHECK (octet_length("brand_logos"."bytes") between 1 and 614400)
);
--> statement-breakpoint
CREATE TABLE "brand_looks" (
	"organisation_id" uuid PRIMARY KEY NOT NULL,
	"main_color" text NOT NULL,
	"accent_color" text NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "brand_looks_colors" CHECK ("brand_looks"."main_color" ~ '^#[0-9A-F]{6}$' and "brand_looks"."accent_color" ~ '^#[0-9A-F]{6}$')
);
--> statement-breakpoint
ALTER TABLE "brand_logos" ADD CONSTRAINT "brand_logos_organisation_id_organisations_id_fk" FOREIGN KEY ("organisation_id") REFERENCES "public"."organisations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "brand_looks" ADD CONSTRAINT "brand_looks_organisation_id_organisations_id_fk" FOREIGN KEY ("organisation_id") REFERENCES "public"."organisations"("id") ON DELETE cascade ON UPDATE no action;