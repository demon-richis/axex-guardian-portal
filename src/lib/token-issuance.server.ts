import { sql } from "drizzle-orm";
import type { getDb } from "./db/client.server.ts";

type PortalDb = ReturnType<typeof getDb>;

type TokenIssuanceInput = {
  token: string;
  userId: string;
  guildId: string;
  guildName: string;
  guildMemberCount: number;
  expiresAt: Date;
  referenceId: string;
  caseCode: string | null;
  level: "auto" | "low" | "medium" | "high" | "critical";
  autoCandidate: boolean;
  profileSignals: Record<string, unknown>;
  riskSignals: Record<string, unknown>;
  policy: Record<string, unknown> | undefined;
  now: Date;
};

export type TokenIssuanceResult = {
  token: string;
  referenceId: string | null;
  caseCode: string | null;
  expiresAt: Date;
  created: boolean;
};

/**
 * Neon HTTP does not provide a portable interactive transaction boundary for
 * this flow. Keep the active-token decision, token write, and state upsert in
 * one PostgreSQL statement instead. PostgreSQL statements are atomic, and the
 * partial unique index serializes concurrent active requests.
 */
export async function issueTokenAndState(
  db: PortalDb,
  input: TokenIssuanceInput,
): Promise<TokenIssuanceResult | { tokenConflict: true }> {
  await db.execute(sql`
    UPDATE verify_tokens
    SET status = 'expired'
    WHERE user_id = ${input.userId}
      AND guild_id = ${input.guildId}
      AND status IN ('pending', 'bot_update_pending')
      AND expires_at <= ${input.now}
  `);
  const result = await db.execute(sql`
    WITH active_token AS (
      UPDATE verify_tokens AS active
      SET expires_at = GREATEST(active.expires_at, ${input.expiresAt})
      WHERE active.user_id = ${input.userId}
        AND active.guild_id = ${input.guildId}
        AND active.status IN ('pending', 'bot_update_pending')
        AND active.expires_at > ${input.now}
      RETURNING active.token, active.reference_id, active.case_code, active.expires_at
    ),
    requested_token_conflict AS (
      SELECT token
      FROM verify_tokens
      WHERE token = ${input.token}
        AND (user_id <> ${input.userId} OR guild_id <> ${input.guildId})
      LIMIT 1
    ),
    inserted_or_reused AS (
      INSERT INTO verify_tokens (
        token, user_id, guild_id, guild_name, guild_member_count,
        expires_at, used, status, reference_id, case_code,
        initial_level, level, auto_candidate, profile_signals, risk_signals, policy
      )
      SELECT
        ${input.token}, ${input.userId}, ${input.guildId}, ${input.guildName},
        ${input.guildMemberCount}, ${input.expiresAt}, false, 'pending',
        ${input.referenceId}, ${input.caseCode}, ${input.level}, ${input.level},
        ${input.autoCandidate}, ${JSON.stringify(input.profileSignals)}::jsonb,
        ${JSON.stringify(input.riskSignals)}::jsonb,
        ${input.policy === undefined ? null : JSON.stringify(input.policy)}::jsonb
      WHERE NOT EXISTS (SELECT 1 FROM active_token)
        AND NOT EXISTS (SELECT 1 FROM requested_token_conflict)
      ON CONFLICT (user_id, guild_id)
        WHERE status IN ('pending', 'bot_update_pending')
      DO UPDATE SET expires_at = GREATEST(verify_tokens.expires_at, EXCLUDED.expires_at)
      RETURNING token, reference_id, case_code, expires_at,
        (xmax = 0) AS created
    ),
    chosen AS (
      SELECT token, reference_id, case_code, expires_at, created
      FROM inserted_or_reused
      UNION ALL
      SELECT token, reference_id, case_code, expires_at, false AS created
      FROM active_token
      WHERE NOT EXISTS (SELECT 1 FROM inserted_or_reused)
    ),
    state_upsert AS (
      INSERT INTO verification_state (guild_id, user_id, last_reference_id, updated_at, policy)
      SELECT ${input.guildId}, ${input.userId}, reference_id, ${input.now},
        ${input.policy === undefined ? null : JSON.stringify(input.policy)}::jsonb
      FROM chosen
      ON CONFLICT (guild_id, user_id) DO UPDATE SET
        last_reference_id = EXCLUDED.last_reference_id,
        updated_at = EXCLUDED.updated_at,
        policy = CASE
          WHEN ${input.policy === undefined} THEN verification_state.policy
          ELSE EXCLUDED.policy
        END
    )
    SELECT token, reference_id, case_code, expires_at, created
    FROM chosen
  `);

  const row = (
    result.rows as unknown as Array<{
      token: string;
      reference_id: string | null;
      case_code: string | null;
      expires_at: Date | string;
      created: boolean;
    }>
  )[0];
  if (row) {
    return {
      token: row.token,
      referenceId: row.reference_id,
      caseCode: row.case_code,
      expiresAt: row.expires_at instanceof Date ? row.expires_at : new Date(row.expires_at),
      created: Boolean(row.created),
    };
  }
  return { tokenConflict: true };
}
