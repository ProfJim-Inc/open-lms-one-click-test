CREATE TABLE "ai_provider_keys" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organisation_id" uuid NOT NULL,
	"provider" text NOT NULL,
	"model" text NOT NULL,
	"endpoint" text,
	"sealed_key" text NOT NULL,
	"sealed_with" text NOT NULL,
	"last_four" text NOT NULL,
	"in_use" boolean NOT NULL,
	"changed_at" timestamp with time zone DEFAULT now() NOT NULL,
	"changed_by" uuid,
	CONSTRAINT "ai_provider_keys_org_provider" UNIQUE("organisation_id","provider"),
	CONSTRAINT "ai_provider_keys_provider_known" CHECK ("ai_provider_keys"."provider" in ('openai', 'anthropic', 'google', 'azure_openai')),
	CONSTRAINT "ai_provider_keys_last_four" CHECK (length("ai_provider_keys"."last_four") = 4),
	CONSTRAINT "ai_provider_keys_endpoint" CHECK (("ai_provider_keys"."provider" = 'azure_openai') = ("ai_provider_keys"."endpoint" is not null))
);
--> statement-breakpoint
ALTER TABLE "ai_provider_keys" ADD CONSTRAINT "ai_provider_keys_organisation_id_organisations_id_fk" FOREIGN KEY ("organisation_id") REFERENCES "public"."organisations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ai_provider_keys" ADD CONSTRAINT "ai_provider_keys_changed_by_users_id_fk" FOREIGN KEY ("changed_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "ai_provider_keys_one_in_use" ON "ai_provider_keys" USING btree ("organisation_id") WHERE "ai_provider_keys"."in_use";