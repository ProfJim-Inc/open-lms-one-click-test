CREATE TABLE "mcp_settings" (
	"organisation_id" uuid PRIMARY KEY NOT NULL,
	"enabled" boolean NOT NULL,
	"chatgpt" boolean NOT NULL,
	"claude" boolean NOT NULL,
	"version" integer NOT NULL
);
--> statement-breakpoint
ALTER TABLE "mcp_settings" ADD CONSTRAINT "mcp_settings_organisation_id_organisations_id_fk" FOREIGN KEY ("organisation_id") REFERENCES "public"."organisations"("id") ON DELETE cascade ON UPDATE no action;