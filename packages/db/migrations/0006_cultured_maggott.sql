CREATE TABLE "consents" (
	"organisation_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"source" text NOT NULL,
	"granted" boolean NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "consents_pk" PRIMARY KEY("user_id","source"),
	CONSTRAINT "consents_source_known" CHECK ("consents"."source" in ('hr', 'crm', 'docs', 'tickets'))
);
--> statement-breakpoint
CREATE TABLE "context_policies" (
	"organisation_id" uuid NOT NULL,
	"item_id" uuid NOT NULL,
	"allowed_fields" text[] NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "context_policies_pk" PRIMARY KEY("organisation_id","item_id"),
	CONSTRAINT "context_policies_allowed_fields_known" CHECK ("context_policies"."allowed_fields" <@ array['role', 'team', 'skills', 'accounts', 'deals', 'docs', 'tickets']::text[]),
	CONSTRAINT "context_policies_allowed_fields_once" CHECK (cardinality(array_positions("allowed_fields", 'role')) <= 1 and cardinality(array_positions("allowed_fields", 'team')) <= 1 and cardinality(array_positions("allowed_fields", 'skills')) <= 1 and cardinality(array_positions("allowed_fields", 'accounts')) <= 1 and cardinality(array_positions("allowed_fields", 'deals')) <= 1 and cardinality(array_positions("allowed_fields", 'docs')) <= 1 and cardinality(array_positions("allowed_fields", 'tickets')) <= 1)
);
--> statement-breakpoint
ALTER TABLE "consents" ADD CONSTRAINT "consents_organisation_id_organisations_id_fk" FOREIGN KEY ("organisation_id") REFERENCES "public"."organisations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "consents" ADD CONSTRAINT "consents_user_organisation_fk" FOREIGN KEY ("user_id","organisation_id") REFERENCES "public"."users"("id","organisation_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "context_policies" ADD CONSTRAINT "context_policies_organisation_id_organisations_id_fk" FOREIGN KEY ("organisation_id") REFERENCES "public"."organisations"("id") ON DELETE cascade ON UPDATE no action;