CREATE TABLE "person_invites" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organisation_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"token_hash" text NOT NULL,
	"invited_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_sent_at" timestamp with time zone DEFAULT now() NOT NULL,
	"send_count" integer DEFAULT 1 NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"cancelled_at" timestamp with time zone,
	"accepted_at" timestamp with time zone,
	"last_mail_outcome" text,
	CONSTRAINT "person_invites_token_is_a_hash" CHECK ("person_invites"."token_hash" ~ '^[0-9a-f]{64}$'),
	CONSTRAINT "person_invites_send_count_positive" CHECK ("person_invites"."send_count" >= 1),
	CONSTRAINT "person_invites_mail_outcome_known" CHECK ("person_invites"."last_mail_outcome" in ('sent', 'not_configured', 'failed'))
);
--> statement-breakpoint
ALTER TABLE "person_invites" ADD CONSTRAINT "person_invites_organisation_id_organisations_id_fk" FOREIGN KEY ("organisation_id") REFERENCES "public"."organisations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "person_invites" ADD CONSTRAINT "person_invites_invited_by_users_id_fk" FOREIGN KEY ("invited_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "person_invites" ADD CONSTRAINT "person_invites_user_organisation_fk" FOREIGN KEY ("user_id","organisation_id") REFERENCES "public"."users"("id","organisation_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "person_invites_token_hash" ON "person_invites" USING btree ("token_hash");--> statement-breakpoint
CREATE UNIQUE INDEX "person_invites_one_live_per_person" ON "person_invites" USING btree ("user_id") WHERE "person_invites"."cancelled_at" is null and "person_invites"."accepted_at" is null;