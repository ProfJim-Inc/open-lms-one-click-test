CREATE TABLE "scim_tokens" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organisation_id" uuid NOT NULL,
	"label" text,
	"token_hash" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_used_at" timestamp with time zone,
	"revoked_at" timestamp with time zone,
	CONSTRAINT "scim_tokens_sha256" CHECK ("scim_tokens"."token_hash" ~ '^[0-9a-f]{64}$'),
	CONSTRAINT "scim_tokens_label_length" CHECK (char_length("scim_tokens"."label") between 1 and 200)
);
--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "scim_user_name" text;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "scim_name" jsonb;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "scim_deleted_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "audit_events" ADD COLUMN "actor_type" text DEFAULT 'person' NOT NULL;--> statement-breakpoint
ALTER TABLE "scim_tokens" ADD CONSTRAINT "scim_tokens_organisation_id_organisations_id_fk" FOREIGN KEY ("organisation_id") REFERENCES "public"."organisations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "scim_tokens_org" ON "scim_tokens" USING btree ("organisation_id");--> statement-breakpoint
-- Count all rows in each conflicting set, using the same key as the index below.
DO $$
DECLARE
  conflicting_rows bigint;
BEGIN
  SELECT coalesce(sum(row_count), 0) INTO conflicting_rows
  FROM (
    SELECT count(*) AS row_count
    FROM "users"
    GROUP BY "organisation_id", lower(coalesce("scim_user_name", "email"))
    HAVING count(*) > 1
  ) AS conflicts;

  IF conflicting_rows > 0 THEN
    RAISE EXCEPTION 'Cannot create users_org_scim_user_name: % conflicting rows share a SCIM username within an organisation (ignoring case). They must be merged first.', conflicting_rows;
  END IF;
END $$;--> statement-breakpoint
CREATE UNIQUE INDEX "users_org_scim_user_name" ON "users" USING btree ("organisation_id",lower(coalesce("scim_user_name", "email")));--> statement-breakpoint
ALTER TABLE "audit_events" ADD CONSTRAINT "audit_events_actor_type" CHECK ("audit_events"."actor_type" in ('person', 'scim_token'));
