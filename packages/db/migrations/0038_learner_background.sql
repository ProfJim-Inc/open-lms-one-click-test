CREATE TABLE "learner_backgrounds" (
	"organisation_id" uuid PRIMARY KEY NOT NULL,
	"version" uuid DEFAULT gen_random_uuid() NOT NULL,
	"content_type" text NOT NULL,
	"bytes" "bytea" NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "learner_backgrounds_content_type_known" CHECK ("learner_backgrounds"."content_type" in ('image/webp', 'image/jpeg', 'image/png')),
	CONSTRAINT "learner_backgrounds_size" CHECK (octet_length("learner_backgrounds"."bytes") between 1 and 614400)
);
--> statement-breakpoint
ALTER TABLE "learner_backgrounds" ADD CONSTRAINT "learner_backgrounds_organisation_id_organisations_id_fk" FOREIGN KEY ("organisation_id") REFERENCES "public"."organisations"("id") ON DELETE cascade ON UPDATE no action;