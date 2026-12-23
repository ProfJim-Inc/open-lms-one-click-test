-- Hand-written: drizzle-kit cannot express triggers. Consent answers are evidence, so a row is
-- never changed; DELETE stays allowed only because deleting an organisation cascades here.
CREATE FUNCTION "consent_events_reject_update"() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'consent_events is append-only: record a new answer instead of changing one'
    USING ERRCODE = 'restrict_violation';
END;
$$;
--> statement-breakpoint
CREATE TRIGGER "consent_events_append_only"
BEFORE UPDATE ON "consent_events"
FOR EACH ROW EXECUTE FUNCTION "consent_events_reject_update"();
