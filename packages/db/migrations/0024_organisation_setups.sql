CREATE TABLE "organisation_setups" (
	"organisation_id" uuid PRIMARY KEY NOT NULL,
	"sign_in" text,
	"people" text,
	"content" text,
	"completed_at" timestamp with time zone DEFAULT now() NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	CONSTRAINT "organisation_setups_all_or_no_answers" CHECK (num_nonnulls("organisation_setups"."sign_in", "organisation_setups"."people", "organisation_setups"."content") in (0, 3)),
	CONSTRAINT "organisation_setups_sign_in" CHECK ("organisation_setups"."sign_in" in ('company', 'google', 'password')),
	CONSTRAINT "organisation_setups_people" CHECK ("organisation_setups"."people" in ('sync', 'first-sign-in', 'csv')),
	CONSTRAINT "organisation_setups_content" CHECK ("organisation_setups"."content" in ('bring', 'upload', 'empty'))
);
--> statement-breakpoint
ALTER TABLE "organisation_setups" ADD CONSTRAINT "organisation_setups_organisation_id_organisations_id_fk" FOREIGN KEY ("organisation_id") REFERENCES "public"."organisations"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
-- Existing organisations should not see first-run setup after an upgrade.
INSERT INTO "organisation_setups" ("organisation_id") SELECT "id" FROM "organisations";
