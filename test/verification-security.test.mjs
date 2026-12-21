import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import test from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { and, eq, inArray, lt } from "drizzle-orm";
import * as schema from "../src/lib/db/schema.ts";
import { issueVerificationChallenge } from "../src/lib/verification-challenge.server.ts";
import { submitVerificationChallenge } from "../src/lib/verification-submit.server.ts";
import { processBotCallbackOutboxWith } from "../src/lib/bot-callback-outbox.server.ts";
import { verificationCallbackBody } from "../src/lib/verification-callback-body.ts";
import { bindOAuthIdentity } from "../src/lib/discord-identity.server.ts";
import { isSameOrigin } from "../src/lib/rate-limit.server.ts";
import { isReferenceIdCollision } from "../src/lib/reference-id.server.ts";
import { releaseVerificationState } from "../src/lib/verification-state.server.ts";
import { acknowledgeVerificationRules } from "../src/lib/verification-rules.server.ts";
import { queueCriticalVerification } from "../src/lib/verification-critical.server.ts";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const migrationDir = join(root, "drizzle");
const migrationFiles = [
  "0000_outgoing_azazel.sql",
  "0001_lowly_silver_samurai.sql",
  "0002_absent_goblin_queen.sql",
  "0003_server_verified_challenge_outbox.sql",
  "0004_durable_verification_state.sql",
  "0005_turnstile_challenge_timing.sql",
  "0006_shared_rate_limits_and_ip_cache.sql",
  "0007_lock_legacy_exhausted_verification_state.sql",
  "0008_bot_case_codes.sql",
  "0009_verification_policy.sql",
  "0010_audit_logs_ip_window.sql",
  "0011_verification_levels.sql",
  "0012_verification_rules_acknowledgement.sql",
  "0013_active_token_guild_user_unique.sql",
  "0014_honeypot_shadow.sql",
  "0015_honeypot_sensitivity.sql",
];

async function applyMigration(client, name) {
  const contents = await readFile(join(migrationDir, name), "utf8");
  await client.exec(contents.replaceAll("--> statement-breakpoint", ""));
}

async function freshDb({ through = migrationFiles.length } = {}) {
  const client = new PGlite();
  for (const migration of migrationFiles.slice(0, through)) await applyMigration(client, migration);
  return { client, db: drizzle(client, { schema }) };
}

function snowflakeFrom(date) {
  return (((BigInt(date.getTime()) - 1_420_071_776_000n) << 22n) + 1n).toString();
}

async function seedToken(
  db,
  {
    token = `test-${Math.random().toString(16).slice(2)}`,
    referenceId = `AX-${Math.random().toString(16).slice(2, 10).toUpperCase().padEnd(8, "0")}`,
    userId,
    guildId = "test-guild",
    now = new Date(),
    expiresInMs = 60 * 60 * 1000,
    discordId = snowflakeFrom(new Date(now.getTime() - 30 * 86_400_000)),
    discordAvatar = null,
    policy,
    level = "low",
  } = {},
) {
  const targetUserId = userId ?? discordId;
  const cleanupNow = new Date();
  if (expiresInMs > 0) {
    await db
      .update(schema.verifyTokens)
      .set({ status: "expired" })
      .where(
        and(
          eq(schema.verifyTokens.guildId, guildId),
          eq(schema.verifyTokens.userId, targetUserId),
          lt(schema.verifyTokens.expiresAt, cleanupNow),
          inArray(schema.verifyTokens.status, ["pending", "bot_update_pending"]),
        ),
      );
  }
  await db.insert(schema.verifyTokens).values({
    token,
    userId: targetUserId,
    guildId,
    guildName: "Isolated Test Guild",
    expiresAt: new Date(now.getTime() + expiresInMs),
    used: false,
    status: "pending",
    level,
    referenceId,
    discordId,
    discordUsername: "staging-user",
    discordAvatar,
    attempts: 0,
    ...(policy ? { policy } : {}),
  });
  return { token, referenceId, discordId, userId: targetUserId };
}

async function challengeFor(db, token, now = new Date()) {
  const issued = await issueVerificationChallenge(db, token, now);
  assert.equal(
    issued.success,
    true,
    `Challenge issue error: ${issued.success ? "" : issued.error}`,
  );
  const row = (
    await db.select().from(schema.verifyTokens).where(eq(schema.verifyTokens.token, token))
  )[0];
  assert.ok(row?.challengeIssuedAt);
  assert.ok(issued.challenge.turnstileCData);
  return { challenge: issued.challenge, correctAnswer: "turnstile-placeholder", row };
}

function submitInput(seed, challenge, answer, overrides = {}) {
  return {
    token: seed.token,
    challengeId: challenge.challengeId,
    answer,
    turnstileToken: "dev-bypass",
    discordId: seed.discordId,
    discordTag: "staging-user",
    clickMs: 8_000,
    observedIp: "198.51.100.14",
    requestHostname: "portal.test",
    isVpn: false,
    vpnTypeDetected: null,
    now: new Date(),
    ...overrides,
  };
}

test("durable-state migration backfills only from each user's latest token", async () => {
  const client = new PGlite();
  try {
    for (const migration of migrationFiles.slice(0, 4)) await applyMigration(client, migration);
    await applyMigration(client, "0005_turnstile_challenge_timing.sql");
    await applyMigration(client, "0008_bot_case_codes.sql");
    await applyMigration(client, "0009_verification_policy.sql");
    await applyMigration(client, "0010_audit_logs_ip_window.sql");
    await applyMigration(client, "0011_verification_levels.sql");
    await applyMigration(client, "0012_verification_rules_acknowledgement.sql");
    const db = drizzle(client, { schema });
    const base = new Date(Date.now() - 2_000);
    const future = new Date(Date.now() + 86_400_000);
    await db.insert(schema.verifyTokens).values([
      {
        token: "backfill-completed-old",
        userId: "backfill-completed-user",
        guildId: "backfill-guild",
        guildName: "Backfill Guild",
        expiresAt: future,
        status: "locked",
        attempts: 3,
        createdAt: base,
      },
      {
        token: "backfill-completed-latest",
        userId: "backfill-completed-user",
        guildId: "backfill-guild",
        guildName: "Backfill Guild",
        expiresAt: future,
        status: "completed",
        attempts: 0,
        createdAt: new Date(base.getTime() + 1_000),
      },
      {
        token: "backfill-pending-old",
        userId: "backfill-pending-user",
        guildId: "backfill-guild",
        guildName: "Backfill Guild",
        expiresAt: future,
        status: "completed",
        attempts: 0,
        createdAt: base,
      },
      {
        token: "backfill-pending-latest",
        userId: "backfill-pending-user",
        guildId: "backfill-guild",
        guildName: "Backfill Guild",
        expiresAt: future,
        status: "pending",
        attempts: 2,
        cooldownUntil: future,
        createdAt: new Date(base.getTime() + 1_000),
      },
    ]);
    await applyMigration(client, "0004_durable_verification_state.sql");
    await applyMigration(client, "0009_verification_policy.sql");
    const states = await db.select().from(schema.verificationState);
    const completedState = states.find((state) => state.userId === "backfill-completed-user");
    const pendingState = states.find((state) => state.userId === "backfill-pending-user");
    assert.equal(completedState.attempts, 0);
    assert.equal(completedState.lockedAt, null);
    assert.equal(completedState.cooldownUntil, null);
    assert.equal(pendingState.attempts, 2);
    assert.equal(pendingState.lockedAt, null);
    assert.equal(pendingState.cooldownUntil?.toISOString(), future.toISOString());
  } finally {
    await client.close();
  }
});

test("migration hardens legacy rows with three attempts into durable locks", async () => {
  // 0008 only adds an independent column; apply it first so the current schema can seed rows.
  const { client, db } = await freshDb({ through: 7 });
  try {
    await applyMigration(client, "0008_bot_case_codes.sql");
    await applyMigration(client, "0009_verification_policy.sql");
    await applyMigration(client, "0010_audit_logs_ip_window.sql");
    await applyMigration(client, "0011_verification_levels.sql");
    await applyMigration(client, "0012_verification_rules_acknowledgement.sql");
    const seed = await seedToken(db, {
      token: "legacy-three-failures",
    });
    await db.insert(schema.verificationState).values({
      guildId: "test-guild",
      userId: seed.userId,
      attempts: 3,
      cooldownUntil: new Date(Date.now() + 60_000),
    });
    await applyMigration(client, "0007_lock_legacy_exhausted_verification_state.sql");
    const [state] = await db
      .select()
      .from(schema.verificationState)
      .where(eq(schema.verificationState.userId, seed.userId));
    assert.ok(state.lockedAt);
    assert.equal(state.cooldownUntil, null);
  } finally {
    await client.close();
  }
});

test("challenge is random, server-bound, and duplicate issuance returns the same Turnstile context", async () => {
  const { client, db } = await freshDb();
  try {
    const seed = await seedToken(db);
    const first = await issueVerificationChallenge(db, seed.token);
    const repeated = await issueVerificationChallenge(db, seed.token);
    const row = (
      await db.select().from(schema.verifyTokens).where(eq(schema.verifyTokens.token, seed.token))
    )[0];
    assert.equal(first.success, true);
    assert.equal(repeated.success, true);
    assert.deepEqual(repeated.challenge, first.challenge);
    assert.match(first.challenge.challengeId, /^[a-f0-9]{48}$/);
    assert.equal(first.challenge.turnstileCData.length, 64);
    assert.equal(row.challengePrompt, null);
    assert.equal(row.challengeOptions, null);
    assert.equal(row.challengeAnswerHash, null);
    assert.ok(row.challengeIssuedAt);
    assert.ok(row.challengeExpiresAt.getTime() <= row.expiresAt.getTime());
  } finally {
    await client.close();
  }
});

test("medium verification requires a durable, identity-bound rules acknowledgement", async () => {
  const { client, db } = await freshDb();
  try {
    const seed = await seedToken(db, { level: "medium" });
    const now = new Date();
    assert.deepEqual(await issueVerificationChallenge(db, seed.token, now), {
      success: false,
      error: "rules_ack_required",
    });

    assert.deepEqual(await acknowledgeVerificationRules(db, seed.token, "different-user", now), {
      success: false,
      error: "identity_mismatch",
    });
    const acknowledged = await acknowledgeVerificationRules(db, seed.token, seed.discordId, now);
    assert.equal(acknowledged.success, true);
    if (!acknowledged.success) return;
    assert.equal(acknowledged.acknowledgedAt.toISOString(), now.toISOString());
    const repeated = await acknowledgeVerificationRules(
      db,
      seed.token,
      seed.discordId,
      new Date(now.getTime() + 1_000),
    );
    assert.equal(repeated.success, true);
    if (repeated.success) assert.equal(repeated.acknowledgedAt.toISOString(), now.toISOString());

    const issued = await issueVerificationChallenge(db, seed.token, now);
    assert.equal(issued.success, true);
  } finally {
    await client.close();
  }
});

test("medium submission is rejected before challenge verification until rules are acknowledged", async () => {
  const { client, db } = await freshDb();
  try {
    const seed = await seedToken(db, { level: "medium" });
    const input = submitInput(seed, { challengeId: "a".repeat(48) }, "turnstile-placeholder");
    let turnstileCalls = 0;
    input.turnstileFetch = async () => {
      turnstileCalls += 1;
      throw new Error("Turnstile must not run before acknowledgement");
    };
    const result = await submitVerificationChallenge(db, input);
    assert.deepEqual(result, {
      success: false,
      error: "rules_ack_required",
      httpStatus: 403,
    });
    assert.equal(turnstileCalls, 0);
  } finally {
    await client.close();
  }
});

test("callback request schema rejects passed=true and requires server-verifiable proof fields", () => {
  const proof = {
    token: "staging-token",
    challengeId: "a".repeat(48),
    turnstileToken: "turnstile-response",
  };
  assert.equal(verificationCallbackBody.safeParse(proof).success, true);
  assert.equal(
    verificationCallbackBody.safeParse({
      token: "staging-token",
      challengeId: "a".repeat(48),
      orbitFailure: true,
    }).success,
    true,
  );
  assert.equal(verificationCallbackBody.safeParse({ ...proof, orbitFailure: true }).success, false);
  assert.equal(verificationCallbackBody.safeParse({ ...proof, passed: true }).success, false);
  assert.equal(
    verificationCallbackBody.safeParse({ ...proof, ipAddress: "198.51.100.1" }).success,
    false,
  );
  assert.equal(
    verificationCallbackBody.safeParse({ token: "staging-token", passed: true }).success,
    false,
  );
});

test("callback schema accepts bounded trap signals and rejects unknown or oversized fields", () => {
  const base = {
    token: "token",
    challengeId: "a".repeat(48),
    turnstileToken: "proof",
    trapSignals: {
      trapFieldFilled: ["field_a"],
      trapButtonClicked: { isTrusted: false },
      webdriver: true,
      interactionCount: 2,
      mountToSubmitMs: 120,
      fieldFillSpreadMs: 20,
    },
  };
  assert.equal(verificationCallbackBody.safeParse(base).success, true);
  assert.equal(
    verificationCallbackBody.safeParse({
      ...base,
      trapSignals: { ...base.trapSignals, unexpected: true },
    }).success,
    false,
  );
  assert.equal(
    verificationCallbackBody.safeParse({
      ...base,
      trapSignals: { trapFieldFilled: Array.from({ length: 5 }, (_, i) => `field_${i}`) },
    }).success,
    false,
  );
});

test("browser-only challenge endpoints reject missing or foreign Origin headers", () => {
  assert.equal(
    isSameOrigin(
      new Request("https://portal.test/api/challenge", {
        headers: { Origin: "https://portal.test" },
      }),
    ),
    true,
  );
  assert.equal(
    isSameOrigin(
      new Request("https://portal.test/api/challenge", {
        headers: { Origin: "https://attacker.test" },
      }),
    ),
    false,
  );
  assert.equal(isSameOrigin(new Request("https://portal.test/api/challenge")), false);
});

test("reference collision retry detector recognizes only the designated nested Postgres constraint", () => {
  assert.equal(
    isReferenceIdCollision({
      cause: { code: "23505", constraint: "verify_tokens_reference_id_unique_idx" },
    }),
    true,
  );
  assert.equal(isReferenceIdCollision({ code: "23505", constraint: "verify_tokens_pkey" }), false);
  assert.equal(isReferenceIdCollision({ code: "08006", message: "database unavailable" }), false);
});

test("OAuth identity must equal the bot-issued Discord user and cannot be rebound", async () => {
  const { client, db } = await freshDb();
  try {
    const targetId = snowflakeFrom(new Date(Date.now() - 30 * 86_400_000));
    const seed = await seedToken(db, { userId: targetId, discordId: null });
    const attacker = await bindOAuthIdentity(db, seed.token, {
      id: "999999999999999999",
      username: "different-user",
      avatar: null,
    });
    assert.deepEqual(attacker, { success: false, reason: "identity_mismatch" });

    const intended = await bindOAuthIdentity(db, seed.token, {
      id: targetId,
      username: "intended-user",
      avatar: null,
    });
    assert.deepEqual(intended, { success: true });
    const rebound = await bindOAuthIdentity(db, seed.token, {
      id: "999999999999999999",
      username: "rebound-user",
      avatar: null,
    });
    assert.deepEqual(rebound, { success: false, reason: "identity_mismatch" });
    const row = (
      await db.select().from(schema.verifyTokens).where(eq(schema.verifyTokens.token, seed.token))
    )[0];
    assert.equal(row.discordId, targetId);

    const expiredSeed = await seedToken(db, {
      token: "expired-oauth-token",
      userId: targetId,
      guildId: "expired-oauth-guild",
      discordId: null,
      now: new Date(Date.now() - 2 * 60 * 60 * 1000),
    });
    const expired = await bindOAuthIdentity(db, expiredSeed.token, {
      id: targetId,
      username: "intended-user",
      avatar: null,
    });
    assert.deepEqual(expired, { success: false, reason: "expired_token" });

    const usedSeed = await seedToken(db, {
      token: "used-oauth-token",
      userId: targetId,
      guildId: "used-oauth-guild",
    });
    await db
      .update(schema.verifyTokens)
      .set({ used: true, status: "completed" })
      .where(eq(schema.verifyTokens.token, usedSeed.token));
    const used = await bindOAuthIdentity(db, usedSeed.token, {
      id: targetId,
      username: "intended-user",
      avatar: null,
    });
    assert.deepEqual(used, { success: false, reason: "already_used" });

    const legacyMismatch = await seedToken(db, {
      token: "legacy-mismatched-oauth",
      userId: targetId,
      guildId: "legacy-mismatch-oauth-guild",
      discordId: "999999999999999999",
    });
    const noChallenge = await issueVerificationChallenge(db, legacyMismatch.token);
    assert.equal(noChallenge.success, false);
    assert.equal(noChallenge.error, "identity_required");
    const noSubmission = await submitVerificationChallenge(db, {
      token: legacyMismatch.token,
      challengeId: "a".repeat(48),
      answer: "42",
      discordId: legacyMismatch.discordId,
      observedIp: "198.51.100.14",
      isVpn: false,
      vpnTypeDetected: null,
    });
    assert.equal(noSubmission.error, "identity_mismatch");
  } finally {
    await client.close();
  }
});

test("invalid Turnstile proof consumes an attempt while remaining unable to pass", async () => {
  const { client, db } = await freshDb();
  try {
    const seed = await seedToken(db);
    const { challenge } = await challengeFor(db, seed.token);
    const invalid = await submitVerificationChallenge(db, {
      ...submitInput(seed, challenge, "unused"),
      turnstileToken: "forged-token",
      turnstileEnvironment: {
        NODE_ENV: "production",
        TURNSTILE_SECRET_KEY: "test-secret",
      },
      turnstileFetch: async () => Response.json({ success: false }),
    });
    const row = (
      await db.select().from(schema.verifyTokens).where(eq(schema.verifyTokens.token, seed.token))
    )[0];
    assert.equal(invalid.success, true, JSON.stringify(invalid));
    assert.equal(invalid.passed, false);
    assert.equal(invalid.attempts, 1);
    assert.ok(invalid.cooldownUntil);
    assert.equal(row.attempts, 1);
    assert.ok(row.challengeConsumedAt);
  } finally {
    await client.close();
  }
});

test("Turnstile provider outage fails closed without consuming an attempt", async () => {
  const { client, db } = await freshDb();
  try {
    const seed = await seedToken(db);
    const { challenge } = await challengeFor(db, seed.token);
    const result = await submitVerificationChallenge(db, {
      ...submitInput(seed, challenge, "unused"),
      turnstileToken: "provider-response",
      turnstileEnvironment: { NODE_ENV: "production", TURNSTILE_SECRET_KEY: "test-secret" },
      turnstileFetch: async () => {
        throw new Error("provider unavailable");
      },
    });
    const row = (
      await db.select().from(schema.verifyTokens).where(eq(schema.verifyTokens.token, seed.token))
    )[0];
    assert.deepEqual(result, {
      success: false,
      error: "turnstile_unavailable",
      httpStatus: 503,
    });
    assert.equal(row.attempts, 0);
    assert.equal(row.challengeConsumedAt, null);
  } finally {
    await client.close();
  }
});

test("client clickMs cannot make a valid Turnstile proof fail or pass", async () => {
  const { client, db } = await freshDb();
  try {
    const seed = await seedToken(db);
    const { challenge, row: issuedRow } = await challengeFor(db, seed.token);
    const result = await submitVerificationChallenge(
      db,
      submitInput(seed, challenge, "unused", { clickMs: 0, now: issuedRow.challengeIssuedAt }),
    );
    const row = (
      await db.select().from(schema.verifyTokens).where(eq(schema.verifyTokens.token, seed.token))
    )[0];
    assert.equal(result.passed, true);
    assert.equal(result.attempts, 0);
    assert.equal(row.responseTimeMs, 0);
  } finally {
    await client.close();
  }
});

test("invalid Turnstile attempts escalate across challenges and the third locks the user", async () => {
  const { client, db } = await freshDb();
  try {
    let now = new Date();
    const seed = await seedToken(db, {
      now,
      expiresInMs: 8 * 60 * 60 * 1000,
      discordId: snowflakeFrom(new Date(now.getTime() - 30 * 86_400_000)),
      discordAvatar: "test-avatar",
    });
    let result;
    let lastChallenge;
    for (let index = 0; index < 3; index += 1) {
      const { challenge } = await challengeFor(db, seed.token, now);
      lastChallenge = challenge;
      const submission = submitInput(seed, challenge, "unused", {
        now,
        turnstileToken: `invalid-${index}`,
        turnstileEnvironment: {
          NODE_ENV: "production",
          TURNSTILE_SECRET_KEY: "test-secret",
        },
        turnstileFetch: async () => Response.json({ success: false }),
      });
      const outcomes =
        index === 2
          ? await Promise.all([
              submitVerificationChallenge(db, submission),
              submitVerificationChallenge(db, submission),
            ])
          : [await submitVerificationChallenge(db, submission)];
      result = outcomes[0];
      assert.equal(result.passed, false);
      assert.equal(result.attempts, index + 1);
      if (index === 2) {
        assert.ok(outcomes.every((outcome) => outcome.locked && outcome.attempts === 3));
      }
      if (index < 2) {
        assert.ok(result.cooldownUntil, "each non-terminal wrong attempt must set a cooldown");
        const expectedMinimum = index === 0 ? 3 * 60_000 : 3 * 60 * 60_000;
        assert.ok(new Date(result.cooldownUntil).getTime() - now.getTime() >= expectedMinimum);
        now = new Date(new Date(result.cooldownUntil).getTime() + 1_000);
      }
    }
    const row = (
      await db.select().from(schema.verifyTokens).where(eq(schema.verifyTokens.token, seed.token))
    )[0];
    const outbox = await db.select().from(schema.botCallbackOutbox);
    assert.equal(result.locked, true);
    assert.equal(row.status, "bot_update_pending");
    assert.equal(row.attempts, 3);
    assert.equal(outbox.length, 1);
    assert.equal(outbox[0].payload.passed, false);
    const duplicate = await submitVerificationChallenge(
      db,
      submitInput(seed, lastChallenge, "unused", {
        turnstileToken: "invalid-2",
        turnstileEnvironment: {
          NODE_ENV: "production",
          TURNSTILE_SECRET_KEY: "test-secret",
        },
        turnstileFetch: async () => Response.json({ success: false }),
      }),
    );
    assert.equal(duplicate.locked, true);
  } finally {
    await client.close();
  }
});

test("a definitive Orbit failure immediately locks the request and queues an unverified callback", async () => {
  const { client, db } = await freshDb();
  try {
    const now = new Date();
    const seed = await seedToken(db, {
      now,
      level: "high",
      discordAvatar: "test-avatar",
    });
    const challenge = await challengeFor(db, seed.token, now);
    const result = await submitVerificationChallenge(
      db,
      submitInput(seed, challenge.challenge, "", {
        now,
        turnstileToken: undefined,
        orbitToken: undefined,
        orbitFailure: true,
        orbitEnabledOverride: true,
      }),
    );
    assert.equal(result.success, true);
    assert.equal(result.passed, false);
    assert.equal(result.status, "bot_update_pending");
    assert.equal(result.failureReason, "ORBIT_FAILED");
    assert.equal(result.locked, true);
    assert.equal(result.cooldownUntil, null);

    const row = (
      await db.select().from(schema.verifyTokens).where(eq(schema.verifyTokens.token, seed.token))
    )[0];
    const state = (
      await db
        .select()
        .from(schema.verificationState)
        .where(eq(schema.verificationState.userId, seed.discordId))
    )[0];
    const outbox = await db.select().from(schema.botCallbackOutbox);
    assert.equal(row.used, true);
    assert.equal(row.status, "bot_update_pending");
    assert.equal(row.failureReason, "ORBIT_FAILED");
    assert.ok(state?.lockedAt);
    assert.equal(outbox.length, 1);
    assert.equal(outbox[0].payload.passed, false);
    assert.equal(outbox[0].payload.locked, true);

    const retry = await issueVerificationChallenge(db, seed.token, new Date(now.getTime() + 1_000));
    assert.deepEqual(retry, { success: false, error: "used" });
  } finally {
    await client.close();
  }
});

test("stored policy controls max attempts and per-attempt cooldowns", async () => {
  const { client, db } = await freshDb();
  try {
    let now = new Date();
    const seed = await seedToken(db, {
      now,
      discordAvatar: "test-avatar",
      policy: {
        maxAttempts: 2,
        cooldownsSeconds: [7, 11],
        vpnAction: "block",
        honeypotAction: "quarantine",
        newAccountDays: 7,
        newAccountAction: "flag",
        networkFailMode: "closed",
        verifyTimeoutSeconds: 60,
        reviewEnabled: false,
        reviewTimeoutHours: 24,
        raidAction: "flag",
        autoVerifyEnabled: false,
      },
    });
    let challenge = await challengeFor(db, seed.token, now);
    const first = await submitVerificationChallenge(
      db,
      submitInput(seed, challenge.challenge, "unused", {
        now,
        turnstileEnvironment: { NODE_ENV: "production", TURNSTILE_SECRET_KEY: "test-secret" },
        turnstileFetch: async () => Response.json({ success: false }),
      }),
    );
    assert.equal(first.attempts, 1);
    assert.ok(first.cooldownUntil);
    assert.ok(new Date(first.cooldownUntil).getTime() - now.getTime() >= 7_000);
    now = new Date(new Date(first.cooldownUntil).getTime() + 1_000);
    challenge = await challengeFor(db, seed.token, now);
    const second = await submitVerificationChallenge(
      db,
      submitInput(seed, challenge.challenge, "unused", {
        now,
        turnstileEnvironment: { NODE_ENV: "production", TURNSTILE_SECRET_KEY: "test-secret" },
        turnstileFetch: async () => Response.json({ success: false }),
      }),
    );
    assert.equal(second.attempts, 2);
    assert.equal(second.locked, true);
    assert.equal(second.cooldownUntil, null);
  } finally {
    await client.close();
  }
});

test("same-IP correlation ignores audit users older than 72 hours", async () => {
  const { client, db } = await freshDb();
  try {
    const now = new Date();
    const seed = await seedToken(db, { now });
    await db.insert(schema.auditLogs).values(
      ["old-user-1", "old-user-2", "old-user-3"].map((userId) => ({
        guildId: "test-guild",
        userId,
        eventType: "VERIFIED",
        ipAddress: "198.51.100.14",
        createdAt: new Date(now.getTime() - 73 * 60 * 60 * 1000),
      })),
    );
    const { challenge, correctAnswer } = await challengeFor(db, seed.token, now);
    const result = await submitVerificationChallenge(
      db,
      submitInput(seed, challenge, correctAnswer, {
        now,
      }),
    );
    assert.equal(result.success, true);
    const audit = (
      await db.select().from(schema.auditLogs).where(eq(schema.auditLogs.userId, seed.discordId))
    ).at(-1);
    assert.equal(audit?.flagged, false);
    assert.equal(audit?.flagReason, null);
  } finally {
    await client.close();
  }
});

test("high-level tokens reject Turnstile-only proofs without consuming a failed attempt", async () => {
  const { client, db } = await freshDb();
  try {
    const now = new Date();
    const seed = await seedToken(db, {
      now,
      discordId: snowflakeFrom(new Date(now.getTime() - 6 * 86_400_000)),
      level: "high",
    });
    const { challenge } = await challengeFor(db, seed.token, now);
    const result = await submitVerificationChallenge(
      db,
      submitInput(seed, challenge, "unused", {
        now,
        turnstileToken: "turnstile-only-proof",
        orbitEnabledOverride: true,
      }),
    );
    assert.equal(result.success, false);
    assert.equal(result.error, "invalid_challenge_provider");
    const [state] = await db.select().from(schema.verificationState);
    assert.equal(state.attempts, 0);
    assert.equal((await db.select().from(schema.auditLogs)).length, 0);
    assert.equal((await db.select().from(schema.botCallbackOutbox)).length, 0);
  } finally {
    await client.close();
  }
});

test("a legacy honeypot trigger is weak and cannot cause an act", async () => {
  const { client, db } = await freshDb();
  try {
    const seed = await seedToken(db, { policy: { honeypotShadow: false } });
    const { challenge } = await challengeFor(db, seed.token);
    const result = await submitVerificationChallenge(
      db,
      submitInput(seed, challenge, "unused", {
        honeypotTriggered: true,
        turnstileEnvironment: {
          NODE_ENV: "production",
          TURNSTILE_SECRET_KEY: "test-secret",
        },
        turnstileFetch: async () =>
          Response.json({
            success: true,
            action: "axex_verify",
            hostname: "portal.test",
            cdata: challenge.turnstileCData,
          }),
      }),
    );
    const [row] = await db
      .select()
      .from(schema.verifyTokens)
      .where(eq(schema.verifyTokens.token, seed.token));
    const [outbox] = await db.select().from(schema.botCallbackOutbox);

    assert.equal(result.success, true);
    assert.equal(result.passed, true);
    assert.equal(result.locked, false);
    assert.equal(row.status, "bot_update_pending");
    assert.equal(outbox.payload.passed, true);
    assert.equal(outbox.payload.botDetected, false);
    assert.equal(outbox.payload.honeypotTriggered, true);
    assert.equal(outbox.payload.honeypotBand, "flag");
  } finally {
    await client.close();
  }
});

test("new trap payloads ignore the legacy honeypot boolean for scoring", async () => {
  const { client, db } = await freshDb();
  try {
    const seed = await seedToken(db);
    const { challenge } = await challengeFor(db, seed.token);
    const result = await submitVerificationChallenge(
      db,
      submitInput(seed, challenge, "unused", {
        honeypotTriggered: true,
        trapValues: { field_a: "filled" },
        now: new Date(Date.now() + 1_000),
        turnstileEnvironment: { NODE_ENV: "production", TURNSTILE_SECRET_KEY: "test-secret" },
        turnstileFetch: async () =>
          Response.json({
            success: true,
            action: "axex_verify",
            hostname: "portal.test",
            cdata: challenge.turnstileCData,
          }),
      }),
    );
    assert.equal(result.honeypotScore, 50);
    assert.deepEqual(result.honeypotReasons, ["trap_field_filled"]);
  } finally {
    await client.close();
  }
});

test("shadow honeypot is a red flag but never blocks, locks, or becomes critical", async () => {
  const { client, db } = await freshDb();
  try {
    const seed = await seedToken(db);
    const { challenge } = await challengeFor(db, seed.token);
    const result = await submitVerificationChallenge(
      db,
      submitInput(seed, challenge, "unused", {
        trapSignals: { trapFieldFilled: ["field_a"], webdriver: true },
        turnstileEnvironment: { NODE_ENV: "production", TURNSTILE_SECRET_KEY: "test-secret" },
        turnstileFetch: async () =>
          Response.json({
            success: true,
            action: "axex_verify",
            hostname: "portal.test",
            cdata: challenge.turnstileCData,
          }),
      }),
    );
    const [outbox] = await db.select().from(schema.botCallbackOutbox);
    assert.equal(result.passed, true);
    assert.equal(result.locked, false);
    assert.equal(result.honeypotShadow, true);
    assert.equal(result.honeypotTerminal, false);
    assert.equal(result.honeypotBand, "flag");
    assert.notEqual(result.level, "critical");
    assert.equal(outbox.payload.honeypotShadow, true);
    assert.equal(outbox.payload.honeypotTerminal, false);
    assert.equal(outbox.payload.locked, false);
    assert.equal(outbox.payload.passed, true);
  } finally {
    await client.close();
  }
});

test("portal escalates a blocklist hit to a terminal critical callback", async () => {
  const { client, db } = await freshDb();
  try {
    const seed = await seedToken(db);
    await db
      .update(schema.verifyTokens)
      .set({ riskSignals: { blocklistHit: true } })
      .where(eq(schema.verifyTokens.token, seed.token));
    const { challenge, correctAnswer } = await challengeFor(db, seed.token);
    const result = await submitVerificationChallenge(
      db,
      submitInput(seed, challenge, correctAnswer),
    );
    console.log("HIGH_RESULT", result);
    const [row] = await db
      .select()
      .from(schema.verifyTokens)
      .where(eq(schema.verifyTokens.token, seed.token));
    const [outbox] = await db.select().from(schema.botCallbackOutbox);

    assert.equal(result.passed, false);
    assert.equal(result.level, "critical");
    assert.equal(row.status, "bot_update_pending");
    assert.equal(outbox.payload.level, "critical");
    assert.equal(outbox.payload.passed, false);
    assert.equal(outbox.payload.flagReason, "Blocklist hit");
  } finally {
    await client.close();
  }
});

test("critical risk quarantines immediately through one durable bot callback", async () => {
  const { client, db } = await freshDb();
  try {
    const seed = await seedToken(db);
    assert.equal(await queueCriticalVerification(db, seed.token, "Blocklist hit"), true);
    assert.equal(await queueCriticalVerification(db, seed.token, "Blocklist hit"), false);
    const row = (
      await db.select().from(schema.verifyTokens).where(eq(schema.verifyTokens.token, seed.token))
    )[0];
    const outbox = await db.select().from(schema.botCallbackOutbox);
    assert.equal(row.status, "bot_update_pending");
    assert.equal(row.used, true);
    assert.equal(row.level, "critical");
    assert.equal(outbox.length, 1);
    assert.equal(outbox[0].payload.level, "critical");
    assert.equal(outbox[0].payload.passed, false);
    assert.equal(outbox[0].payload.locked, true);
  } finally {
    await client.close();
  }
});

test("high-risk users are not marked verified by the lower-assurance Turnstile flow", async () => {
  const { client, db } = await freshDb();
  try {
    const seed = await seedToken(db);
    await db
      .update(schema.verifyTokens)
      .set({ riskSignals: { raidBurst: true } })
      .where(eq(schema.verifyTokens.token, seed.token));
    const { challenge, correctAnswer } = await challengeFor(db, seed.token);
    const result = await submitVerificationChallenge(
      db,
      submitInput(seed, challenge, correctAnswer),
    );
    const [outbox] = await db.select().from(schema.botCallbackOutbox);
    assert.equal(result.passed, false);
    assert.equal(result.level, "high");
    assert.equal(outbox.payload.passed, false);
    assert.equal(outbox.payload.level, "high");
    assert.equal(outbox.payload.flagReason, "Raid burst active");
  } finally {
    await client.close();
  }
});

test("correct challenge proof is identity-bound and atomically creates one final outbox callback", async () => {
  const { client, db } = await freshDb();
  try {
    const seed = await seedToken(db);
    await db
      .update(schema.verifyTokens)
      .set({ caseCode: "48151623" })
      .where(eq(schema.verifyTokens.token, seed.token));
    const { challenge, correctAnswer } = await challengeFor(db, seed.token);
    const identityMismatch = await submitVerificationChallenge(
      db,
      submitInput(seed, challenge, correctAnswer, { discordId: "999999999999999999" }),
    );
    assert.equal(identityMismatch.success, false);
    assert.equal(identityMismatch.error, "identity_mismatch");

    const accepted = await submitVerificationChallenge(
      db,
      submitInput(seed, challenge, correctAnswer),
    );
    const duplicate = await submitVerificationChallenge(
      db,
      submitInput(seed, challenge, correctAnswer),
    );
    const row = (
      await db.select().from(schema.verifyTokens).where(eq(schema.verifyTokens.token, seed.token))
    )[0];
    const queued = await db.select().from(schema.botCallbackOutbox);
    assert.equal(accepted.passed, true);
    assert.equal(accepted.status, "bot_update_pending");
    assert.equal(accepted.attempts, 0);
    assert.equal(duplicate.idempotent, true);
    assert.equal(row.used, true);
    assert.equal(queued.length, 1);
    assert.equal(queued[0].referenceId, seed.referenceId);
    assert.equal(queued[0].payload.passed, true);
    assert.equal(queued[0].payload.discordId, seed.discordId);
    assert.equal(queued[0].payload.caseCode, "48151623");
    assert.equal(accepted.caseCode, "48151623");
  } finally {
    await client.close();
  }
});

test("expired challenges and mismatched challenge IDs do not increment attempts", async () => {
  const { client, db } = await freshDb();
  try {
    const seed = await seedToken(db);
    const { challenge, correctAnswer } = await challengeFor(db, seed.token);
    const expired = await submitVerificationChallenge(
      db,
      submitInput(seed, challenge, correctAnswer, { now: new Date(Date.now() + 3 * 60 * 1000) }),
    );
    const wrongId = await submitVerificationChallenge(
      db,
      submitInput(seed, { ...challenge, challengeId: "a".repeat(48) }, correctAnswer),
    );
    const row = (
      await db.select().from(schema.verifyTokens).where(eq(schema.verifyTokens.token, seed.token))
    )[0];
    assert.equal(expired.error, "invalid_or_expired_challenge");
    assert.equal(wrongId.error, "invalid_or_expired_challenge");
    assert.equal(row.attempts, 0);
    assert.equal(row.challengeConsumedAt, null);
  } finally {
    await client.close();
  }
});

test("concurrent duplicate correct submissions produce one attempt and one durable callback", async () => {
  const { client, db } = await freshDb();
  try {
    const seed = await seedToken(db);
    const { challenge, correctAnswer } = await challengeFor(db, seed.token);
    const [first, second] = await Promise.all([
      submitVerificationChallenge(db, submitInput(seed, challenge, correctAnswer)),
      submitVerificationChallenge(db, submitInput(seed, challenge, correctAnswer)),
    ]);
    const row = (
      await db.select().from(schema.verifyTokens).where(eq(schema.verifyTokens.token, seed.token))
    )[0];
    const outbox = await db.select().from(schema.botCallbackOutbox);
    assert.ok(first.success && second.success);
    assert.equal(row.attempts, 0);
    assert.equal(outbox.length, 1);
    assert.ok(first.idempotent || second.idempotent);
  } finally {
    await client.close();
  }
});

test("outbox retries the identical payload/reference after uncertain delivery and completes status on acknowledgement", async () => {
  const { client, db } = await freshDb();
  try {
    const seed = await seedToken(db);
    const { challenge, correctAnswer } = await challengeFor(db, seed.token);
    const accepted = await submitVerificationChallenge(
      db,
      submitInput(seed, challenge, correctAnswer),
    );
    assert.equal(accepted.passed, true);
    const requestBodies = [];
    let calls = 0;
    const fetcher = async (_url, init) => {
      requestBodies.push(init.body);
      calls += 1;
      if (calls === 1) throw new Error("simulated response loss after remote receipt");
      return new Response("ok", { status: 200 });
    };
    const config = { webhookUrl: "https://staging.invalid/callback", apiKey: "test-only-key" };

    assert.deepEqual(await processBotCallbackOutboxWith(db, config, fetcher), {
      delivered: 0,
      retrying: 1,
    });
    await db
      .update(schema.botCallbackOutbox)
      .set({ nextAttemptAt: new Date(0) })
      .where(eq(schema.botCallbackOutbox.token, seed.token));
    assert.deepEqual(await processBotCallbackOutboxWith(db, config, fetcher), {
      delivered: 1,
      retrying: 0,
    });

    const row = (
      await db.select().from(schema.verifyTokens).where(eq(schema.verifyTokens.token, seed.token))
    )[0];
    const outbox = (await db.select().from(schema.botCallbackOutbox))[0];
    assert.equal(requestBodies.length, 2);
    assert.equal(requestBodies[0], requestBodies[1]);
    assert.equal(JSON.parse(requestBodies[0]).referenceId, seed.referenceId);
    assert.equal(outbox.status, "delivered");
    assert.equal(row.status, "completed");
    assert.ok(row.botAcknowledgedAt);
  } finally {
    await client.close();
  }
});

test("immediate and polling outbox workers racing send one bot callback", async () => {
  const { client, db } = await freshDb();
  try {
    const seed = await seedToken(db);
    const { challenge } = await challengeFor(db, seed.token);
    await submitVerificationChallenge(db, submitInput(seed, challenge, "unused"));

    let callbacks = 0;
    const fetcher = async () => {
      callbacks += 1;
      await new Promise((resolve) => setTimeout(resolve, 25));
      return new Response(null, { status: 204 });
    };
    const config = {
      webhookUrl: "https://bot.test/callback",
      apiKey: "shared-test-key",
    };
    const results = await Promise.all([
      processBotCallbackOutboxWith(db, config, fetcher, 1, seed.referenceId),
      processBotCallbackOutboxWith(db, config, fetcher, 1, seed.referenceId),
      processBotCallbackOutboxWith(db, config, fetcher, 1, seed.referenceId),
    ]);
    assert.equal(callbacks, 1);
    assert.equal(
      results.reduce((total, result) => total + result.delivered, 0),
      1,
    );
    assert.equal((await db.select().from(schema.botCallbackOutbox))[0].status, "delivered");
  } finally {
    await client.close();
  }
});

test("stuck outbox rows create one audit alert and are not repeatedly announced", async () => {
  const { client, db } = await freshDb();
  try {
    const seed = await seedToken(db);
    const old = new Date(Date.now() - 6 * 60_000);
    await db.insert(schema.botCallbackOutbox).values({
      referenceId: seed.referenceId,
      token: seed.token,
      payload: { guildId: "test-guild", referenceId: seed.referenceId },
      status: "pending",
      nextAttemptAt: old,
      createdAt: old,
      updatedAt: old,
    });
    const config = { webhookUrl: null, apiKey: null };
    await processBotCallbackOutboxWith(db, config, async () => new Response(null), 1);
    await processBotCallbackOutboxWith(db, config, async () => new Response(null), 1);

    const alerts = await db
      .select()
      .from(schema.auditLogs)
      .where(eq(schema.auditLogs.eventType, "OUTBOX_STUCK"));
    const [outbox] = await db.select().from(schema.botCallbackOutbox);
    assert.equal(alerts.length, 1);
    assert.equal(alerts[0].metadata.referenceId, seed.referenceId);
    assert.ok(outbox.stuckAlertedAt);
  } finally {
    await client.close();
  }
});

test("reference collision preflight aborts migration without changing existing active reference IDs", async () => {
  const { client, db } = await freshDb({ through: 3 });
  try {
    const expiry = new Date(Date.now() + 60 * 60 * 1000);
    await client.query(
      `INSERT INTO verify_tokens (token, user_id, guild_id, guild_name, expires_at, reference_id, used)
       VALUES ($1, $2, $3, $4, $5, $6, $7), ($8, $9, $10, $11, $12, $13, $14)`,
      [
        "legacy-one",
        "u1",
        "g1",
        "Guild",
        expiry,
        "AX-AAAA1111",
        false,
        "legacy-two",
        "u2",
        "g1",
        "Guild",
        expiry,
        "AX-AAAA1111",
        false,
      ],
    );
    await assert.rejects(() => applyMigration(client, migrationFiles[3]));
    const rows = await client.query("SELECT token, reference_id FROM verify_tokens ORDER BY token");
    const outbox = await client.query(
      "SELECT to_regclass('public.bot_callback_outbox') AS table_name",
    );
    const challengeColumn = await client.query(
      "SELECT column_name FROM information_schema.columns WHERE table_name = 'verify_tokens' AND column_name = 'challenge_id'",
    );
    assert.deepEqual(
      rows.rows.map((row) => row.reference_id),
      ["AX-AAAA1111", "AX-AAAA1111"],
    );
    assert.equal(outbox.rows[0].table_name, null);
    assert.equal(challengeColumn.rows.length, 0);
  } finally {
    await client.close();
  }
});

test("new reference IDs remain bot-compatible and the database rejects duplicates", async () => {
  const { client, db } = await freshDb();
  try {
    const seed = await seedToken(db, { referenceId: "AX-1234ABCD" });
    assert.match(seed.referenceId, /^AX-[A-F0-9]{8}$/);
    await assert.rejects(() =>
      seedToken(db, { token: "other-token", referenceId: seed.referenceId }),
    );
  } finally {
    await client.close();
  }
});

test("fail-fail-pass resets durable state and permits a new token", async () => {
  const { client, db } = await freshDb();
  try {
    const start = new Date("2026-01-01T00:00:00.000Z");
    const stableDiscordId = snowflakeFrom(new Date(start.getTime() - 30 * 86_400_000));
    const first = await seedToken(db, {
      token: "reset-state-1",
      now: start,
      expiresInMs: 8 * 60 * 60 * 1000,
      discordId: stableDiscordId,
    });
    const firstChallenge = await challengeFor(db, first.token, start);
    const failedOnce = await submitVerificationChallenge(
      db,
      submitInput(first, firstChallenge.challenge, "unused", {
        now: start,
        turnstileToken: "invalid-first",
        turnstileEnvironment: {
          NODE_ENV: "production",
          TURNSTILE_SECRET_KEY: "test-secret",
        },
        turnstileFetch: async () => Response.json({ success: false }),
      }),
    );
    assert.equal(failedOnce.attempts, 1);

    const secondTime = new Date(start.getTime() + 3 * 60 * 1000 + 1);
    const second = await seedToken(db, {
      token: "reset-state-2",
      userId: first.userId,
      discordId: stableDiscordId,
      now: secondTime,
      expiresInMs: 8 * 60 * 60 * 1000,
    });
    const secondChallenge = await challengeFor(db, second.token, secondTime);
    const failedTwice = await submitVerificationChallenge(
      db,
      submitInput(second, secondChallenge.challenge, "unused", {
        now: secondTime,
        turnstileToken: "invalid-second",
        turnstileEnvironment: {
          NODE_ENV: "production",
          TURNSTILE_SECRET_KEY: "test-secret",
        },
        turnstileFetch: async () => Response.json({ success: false }),
      }),
    );
    assert.equal(failedTwice.attempts, 2);

    const passTime = new Date(secondTime.getTime() + 3 * 86_400_000 + 1);
    const third = await seedToken(db, {
      token: "reset-state-3",
      userId: first.userId,
      discordId: stableDiscordId,
      now: passTime,
      expiresInMs: 8 * 60 * 60 * 1000,
    });
    const thirdChallenge = await challengeFor(db, third.token, passTime);
    const passed = await submitVerificationChallenge(
      db,
      submitInput(third, thirdChallenge.challenge, "unused", { now: passTime }),
    );
    assert.equal(passed.passed, true);
    assert.equal(passed.attempts, 0);
    assert.equal(passed.cooldownUntil, null);
    assert.equal(passed.locked, false);

    const state = (
      await db
        .select()
        .from(schema.verificationState)
        .where(eq(schema.verificationState.userId, first.userId))
    )[0];
    assert.equal(state.attempts, 0);
    assert.equal(state.cooldownUntil, null);
    assert.equal(state.lockedAt, null);

    const fourth = await seedToken(db, {
      token: "reset-state-4",
      userId: first.userId,
      discordId: stableDiscordId,
      now: passTime,
    });
    const newChallenge = await issueVerificationChallenge(db, fourth.token, passTime);
    assert.equal(newChallenge.success, true);
  } finally {
    await client.close();
  }
});

test("expired challenge race does not increment durable state when the token claim updates zero rows", async () => {
  const { client, db } = await freshDb();
  try {
    const seed = await seedToken(db);
    const issued = await challengeFor(db, seed.token);
    let executeCount = 0;
    const racedDb = new Proxy(db, {
      get(target, property) {
        if (property === "execute") {
          return async (query) => {
            executeCount += 1;
            if (executeCount === 2) {
              await db
                .update(schema.verifyTokens)
                .set({ challengeExpiresAt: new Date(issued.row.challengeIssuedAt.getTime() - 1) })
                .where(eq(schema.verifyTokens.token, seed.token));
            }
            return target.execute(query);
          };
        }
        const value = Reflect.get(target, property, target);
        return typeof value === "function" ? value.bind(target) : value;
      },
    });
    const result = await submitVerificationChallenge(
      racedDb,
      submitInput(seed, issued.challenge, "unused"),
    );
    const state = (
      await db
        .select()
        .from(schema.verificationState)
        .where(eq(schema.verificationState.userId, seed.userId))
    )[0];
    assert.equal(result.error, "challenge_already_consumed");
    assert.equal(state.attempts, 0);
    assert.equal(state.cooldownUntil, null);
  } finally {
    await client.close();
  }
});

test("durable verification state survives token expiry, locks across new tokens, and resets on release", async () => {
  const { client, db } = await freshDb();
  try {
    const start = new Date("2026-01-01T00:00:00.000Z");
    const first = await seedToken(db, {
      token: "durable-state-1",
      now: start,
      expiresInMs: 8 * 60 * 60 * 1000,
      discordId: snowflakeFrom(new Date(start.getTime() - 30 * 86_400_000)),
      discordAvatar: "durable-state-avatar",
    });
    const firstChallenge = await challengeFor(db, first.token, start);
    const failedOnce = await submitVerificationChallenge(
      db,
      submitInput(first, firstChallenge.challenge, "unused", {
        now: start,
        turnstileToken: "invalid-first",
        turnstileEnvironment: {
          NODE_ENV: "production",
          TURNSTILE_SECRET_KEY: "test-secret",
        },
        turnstileFetch: async () => Response.json({ success: false }),
      }),
    );
    assert.equal(failedOnce.attempts, 1);

    const second = await seedToken(db, {
      token: "durable-state-2",
      referenceId: "AX-DURABLE02",
      userId: first.userId,
      discordId: first.discordId,
      discordAvatar: "durable-state-avatar",
      now: start,
      expiresInMs: 8 * 60 * 60 * 1000,
    });
    const duringCooldown = await issueVerificationChallenge(
      db,
      second.token,
      new Date(start.getTime() + 1_000),
    );
    assert.equal(duringCooldown.success, false);
    assert.equal(duringCooldown.error, "cooldown");
    assert.equal(duringCooldown.attempts, 1);

    const afterFirstCooldown = new Date(start.getTime() + 3 * 60 * 1000 + 1);
    const secondChallenge = await challengeFor(db, second.token, afterFirstCooldown);
    const failedTwice = await submitVerificationChallenge(
      db,
      submitInput(second, secondChallenge.challenge, "unused", {
        now: afterFirstCooldown,
        turnstileToken: "invalid-second",
        turnstileEnvironment: {
          NODE_ENV: "production",
          TURNSTILE_SECRET_KEY: "test-secret",
        },
        turnstileFetch: async () => Response.json({ success: false }),
      }),
    );
    assert.equal(failedTwice.attempts, 2);

    const third = await seedToken(db, {
      token: "durable-state-3",
      referenceId: "AX-DURABLE03",
      userId: first.userId,
      discordId: first.discordId,
      discordAvatar: "durable-state-avatar",
      now: start,
      expiresInMs: 8 * 60 * 60 * 1000,
    });
    const stillCooling = await issueVerificationChallenge(
      db,
      third.token,
      new Date(start.getTime() + 10 * 60 * 1000 + 1),
    );
    assert.equal(stillCooling.success, false);
    assert.equal(stillCooling.error, "cooldown");
    assert.equal(stillCooling.attempts, 2);

    const afterSecondCooldown = new Date(afterFirstCooldown.getTime() + 3 * 60 * 60 * 1000 + 1);
    const thirdChallenge = await challengeFor(db, third.token, afterSecondCooldown);
    const locked = await submitVerificationChallenge(
      db,
      submitInput(third, thirdChallenge.challenge, "unused", {
        now: afterSecondCooldown,
        turnstileToken: "invalid-third",
        turnstileEnvironment: {
          NODE_ENV: "production",
          TURNSTILE_SECRET_KEY: "test-secret",
        },
        turnstileFetch: async () => Response.json({ success: false }),
      }),
    );
    assert.equal(locked.attempts, 3);
    assert.equal(locked.locked, true);

    const fourth = await seedToken(db, {
      token: "durable-state-4",
      referenceId: "AX-DURABLE04",
      userId: first.userId,
      discordId: first.discordId,
      discordAvatar: "durable-state-avatar",
      now: start,
      expiresInMs: 8 * 60 * 60 * 1000,
    });
    const blocked = await issueVerificationChallenge(
      db,
      fourth.token,
      new Date(afterSecondCooldown.getTime() + 1_000),
    );
    assert.equal(blocked.success, false);
    assert.equal(blocked.error, "locked");

    assert.equal(
      await releaseVerificationState(
        db,
        "test-guild",
        first.userId,
        new Date(afterSecondCooldown.getTime() + 2_000),
      ),
      true,
    );
    const released = await issueVerificationChallenge(
      db,
      fourth.token,
      new Date(afterSecondCooldown.getTime() + 2_000),
    );
    assert.equal(released.success, true);
    const state = (await db.select().from(schema.verificationState))[0];
    assert.equal(state.attempts, 0);
    assert.equal(state.lockedAt, null);
    assert.equal(state.cooldownUntil, null);
  } finally {
    await client.close();
  }
});
