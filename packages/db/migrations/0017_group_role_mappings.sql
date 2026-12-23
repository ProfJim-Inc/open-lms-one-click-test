CREATE TABLE "group_role_mappings" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organisation_id" uuid NOT NULL,
	"group_path" text NOT NULL,
	"role" text NOT NULL,
	"org_unit_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "group_role_mappings_grant_unique" UNIQUE NULLS NOT DISTINCT("organisation_id","group_path","role","org_unit_id"),
	CONSTRAINT "group_role_mappings_it_admin_not_over_unit" CHECK ("group_role_mappings"."org_unit_id" is null or "group_role_mappings"."role" <> 'it_admin')
);
--> statement-breakpoint
ALTER TABLE "group_role_mappings" ADD CONSTRAINT "group_role_mappings_organisation_id_organisations_id_fk" FOREIGN KEY ("organisation_id") REFERENCES "public"."organisations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "group_role_mappings" ADD CONSTRAINT "group_role_mappings_unit_organisation_fk" FOREIGN KEY ("org_unit_id","organisation_id") REFERENCES "public"."org_units"("id","organisation_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "group_role_mappings_unit" ON "group_role_mappings" USING btree ("org_unit_id");