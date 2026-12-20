ALTER TABLE "guild_configs" ADD COLUMN "honeypot_sensitivity" text DEFAULT 'medium' NOT NULL;
ALTER TABLE "verify_tokens" ADD COLUMN "challenge_served_at" timestamp with time zone;
ALTER TABLE "suspicious_attempts" ADD COLUMN "honeypot_score" integer;
ALTER TABLE "suspicious_attempts" ADD COLUMN "honeypot_reasons" jsonb;
ALTER TABLE "suspicious_attempts" ADD COLUMN "honeypot_band" text;
ALTER TABLE "suspicious_attempts" ADD COLUMN "honeypot_shadow" boolean;
ALTER TABLE "suspicious_attempts" ADD COLUMN "honeypot_effective_action" text;
