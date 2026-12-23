CREATE TABLE "org_unit_members" (
	"org_unit_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"organisation_id" uuid NOT NULL,
	"source" text DEFAULT 'manual' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "org_unit_members_pk" PRIMARY KEY("org_unit_id","user_id")
);
--> statement-breakpoint
CREATE TABLE "org_units" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organisation_id" uuid NOT NULL,
	"parent_id" uuid,
	"kind" text NOT NULL,
	"name" text NOT NULL,
	"source" text DEFAULT 'manual' NOT NULL,
	"source_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "org_units_id_organisation_id_unique" UNIQUE("id","organisation_id"),
	CONSTRAINT "org_units_kind_known" CHECK ("org_units"."kind" in ('division', 'team')),
	CONSTRAINT "org_units_not_own_parent" CHECK ("org_units"."parent_id" <> "org_units"."id")
);
--> statement-breakpoint
CREATE TABLE "role_assignments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organisation_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"role" text NOT NULL,
	"org_unit_id" uuid,
	"source" text DEFAULT 'manual' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "role_assignments_user_role_scope_source" UNIQUE NULLS NOT DISTINCT("user_id","role","org_unit_id","source")
);
--> statement-breakpoint
DROP INDEX "users_org_external_id";--> statement-breakpoint
ALTER TABLE "users" ALTER COLUMN "external_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "display_name" text;--> statement-breakpoint
-- Everyone already here has signed in before, so they start active. New people start invited.
ALTER TABLE "users" ADD COLUMN "status" text DEFAULT 'active' NOT NULL;--> statement-breakpoint
ALTER TABLE "users" ALTER COLUMN "status" SET DEFAULT 'invited';--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "deactivated_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "source" text DEFAULT 'manual' NOT NULL;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "source_id" text;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "updated_at" timestamp with time zone DEFAULT now() NOT NULL;--> statement-breakpoint
ALTER TABLE "org_unit_members" ADD CONSTRAINT "org_unit_members_organisation_id_organisations_id_fk" FOREIGN KEY ("organisation_id") REFERENCES "public"."organisations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "org_unit_members" ADD CONSTRAINT "org_unit_members_unit_organisation_fk" FOREIGN KEY ("org_unit_id","organisation_id") REFERENCES "public"."org_units"("id","organisation_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "org_unit_members" ADD CONSTRAINT "org_unit_members_user_organisation_fk" FOREIGN KEY ("user_id","organisation_id") REFERENCES "public"."users"("id","organisation_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "org_units" ADD CONSTRAINT "org_units_organisation_id_organisations_id_fk" FOREIGN KEY ("organisation_id") REFERENCES "public"."organisations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "org_units" ADD CONSTRAINT "org_units_parent_organisation_fk" FOREIGN KEY ("parent_id","organisation_id") REFERENCES "public"."org_units"("id","organisation_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "role_assignments" ADD CONSTRAINT "role_assignments_organisation_id_organisations_id_fk" FOREIGN KEY ("organisation_id") REFERENCES "public"."organisations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "role_assignments" ADD CONSTRAINT "role_assignments_user_organisation_fk" FOREIGN KEY ("user_id","organisation_id") REFERENCES "public"."users"("id","organisation_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "role_assignments" ADD CONSTRAINT "role_assignments_unit_organisation_fk" FOREIGN KEY ("org_unit_id","organisation_id") REFERENCES "public"."org_units"("id","organisation_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "org_unit_members_user" ON "org_unit_members" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "org_units_org_parent" ON "org_units" USING btree ("organisation_id","parent_id","name","id");--> statement-breakpoint
CREATE UNIQUE INDEX "org_units_org_source_source_id" ON "org_units" USING btree ("organisation_id","source","source_id");--> statement-breakpoint
CREATE INDEX "role_assignments_org_unit" ON "role_assignments" USING btree ("org_unit_id");--> statement-breakpoint
CREATE INDEX "role_assignments_org_role" ON "role_assignments" USING btree ("organisation_id","role");--> statement-breakpoint
-- Existing rows: stop with a reason rather than fail on an index, then store emails lower-case.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM "users" GROUP BY "organisation_id", lower("email") HAVING count(*) > 1) THEN
    RAISE EXCEPTION 'Cannot upgrade: two people in one organisation share an email (ignoring case). Change one of them, then start again.';
  END IF;
  IF EXISTS (SELECT 1 FROM "users" GROUP BY "external_id" HAVING count(*) > 1) THEN
    RAISE EXCEPTION 'Cannot upgrade: two people share a sign-in id, which now belongs to one person. Remove one of them, then start again.';
  END IF;
END $$;--> statement-breakpoint
UPDATE "users" SET "email" = lower("email") WHERE "email" <> lower("email");--> statement-breakpoint
CREATE UNIQUE INDEX "users_external_id" ON "users" USING btree ("external_id");--> statement-breakpoint
CREATE UNIQUE INDEX "users_org_email" ON "users" USING btree ("organisation_id","email");--> statement-breakpoint
CREATE UNIQUE INDEX "users_org_source_source_id" ON "users" USING btree ("organisation_id","source","source_id");--> statement-breakpoint
CREATE INDEX "users_org_display_name" ON "users" USING btree ("organisation_id","display_name","id");--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_email_lower_case" CHECK ("users"."email" = lower("users"."email"));--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_status_known" CHECK ("users"."status" in ('invited', 'active', 'deactivated'));--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_deactivated_has_date" CHECK (("users"."status" = 'deactivated') = ("users"."deactivated_at" is not null));