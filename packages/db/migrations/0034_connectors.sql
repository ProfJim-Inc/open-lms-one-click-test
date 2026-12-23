CREATE TABLE "connector_connections" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organisation_id" uuid NOT NULL,
	"provider" text NOT NULL,
	"sealed_key" text NOT NULL,
	"sealed_with" text NOT NULL,
	"problem" text,
	"connected_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_synced_at" timestamp with time zone,
	"next_sync_at" timestamp with time zone DEFAULT now(),
	"sync_claim" uuid,
	CONSTRAINT "connector_connections_org_provider" UNIQUE("organisation_id","provider"),
	CONSTRAINT "connector_connections_id_org" UNIQUE("id","organisation_id"),
	CONSTRAINT "connector_connections_provider_name" CHECK ("connector_connections"."provider" ~ '^[a-z][a-z0-9_]{0,63}$'),
	CONSTRAINT "connector_connections_problem_known" CHECK ("connector_connections"."problem" in ('key_refused', 'missing_access', 'key_unreadable', 'unavailable'))
);
--> statement-breakpoint
CREATE TABLE "connector_records" (
	"connection_id" uuid NOT NULL,
	"organisation_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"external_id" text NOT NULL,
	"title" text NOT NULL,
	"url" text,
	"allowed_principals" text[] NOT NULL,
	CONSTRAINT "connector_records_pk" PRIMARY KEY("connection_id","kind","external_id"),
	CONSTRAINT "connector_records_kind_known" CHECK ("connector_records"."kind" in ('account', 'deal')),
	CONSTRAINT "connector_records_have_readers" CHECK (cardinality("connector_records"."allowed_principals") > 0)
);
--> statement-breakpoint
ALTER TABLE "connector_connections" ADD CONSTRAINT "connector_connections_organisation_id_organisations_id_fk" FOREIGN KEY ("organisation_id") REFERENCES "public"."organisations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "connector_records" ADD CONSTRAINT "connector_records_connection_fk" FOREIGN KEY ("connection_id","organisation_id") REFERENCES "public"."connector_connections"("id","organisation_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "connector_connections_next_sync" ON "connector_connections" USING btree ("next_sync_at");--> statement-breakpoint
CREATE INDEX "connector_records_readers" ON "connector_records" USING gin ("allowed_principals");