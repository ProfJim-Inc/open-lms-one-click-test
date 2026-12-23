CREATE TABLE "connector_apps" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organisation_id" uuid NOT NULL,
	"provider" text NOT NULL,
	"client_id" text NOT NULL,
	"sealed_key" text NOT NULL,
	"sealed_with" text NOT NULL,
	"saved_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "connector_apps_org_provider" UNIQUE("organisation_id","provider"),
	CONSTRAINT "connector_apps_provider_name" CHECK ("connector_apps"."provider" ~ '^[a-z][a-z0-9_]{0,63}$')
);
--> statement-breakpoint
CREATE TABLE "connector_sign_ins" (
	"organisation_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"provider" text NOT NULL,
	"state_hash" text NOT NULL,
	"sealed_key" text NOT NULL,
	"sealed_with" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	CONSTRAINT "connector_sign_ins_pk" PRIMARY KEY("user_id","provider"),
	CONSTRAINT "connector_sign_ins_state_sha256" CHECK ("connector_sign_ins"."state_hash" ~ '^[0-9a-f]{64}$')
);
--> statement-breakpoint
ALTER TABLE "connector_connections" DROP CONSTRAINT "connector_connections_org_provider";--> statement-breakpoint
ALTER TABLE "connector_connections" DROP CONSTRAINT "connector_connections_problem_known";--> statement-breakpoint
ALTER TABLE "connector_records" DROP CONSTRAINT "connector_records_kind_known";--> statement-breakpoint
ALTER TABLE "connector_connections" ADD COLUMN "user_id" uuid;--> statement-breakpoint
ALTER TABLE "connector_apps" ADD CONSTRAINT "connector_apps_organisation_id_organisations_id_fk" FOREIGN KEY ("organisation_id") REFERENCES "public"."organisations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "connector_sign_ins" ADD CONSTRAINT "connector_sign_ins_user_fk" FOREIGN KEY ("user_id","organisation_id") REFERENCES "public"."users"("id","organisation_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "connector_connections" ADD CONSTRAINT "connector_connections_user_fk" FOREIGN KEY ("user_id","organisation_id") REFERENCES "public"."users"("id","organisation_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "connector_connections" ADD CONSTRAINT "connector_connections_one_each" UNIQUE NULLS NOT DISTINCT("organisation_id","provider","user_id");--> statement-breakpoint
ALTER TABLE "connector_connections" ADD CONSTRAINT "connector_connections_problem_known" CHECK ("connector_connections"."problem" in ('key_refused', 'missing_access', 'key_unreadable', 'app_refused', 'unavailable'));--> statement-breakpoint
ALTER TABLE "connector_records" ADD CONSTRAINT "connector_records_kind_known" CHECK ("connector_records"."kind" in ('account', 'deal', 'doc'));