import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import test from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { and, eq } from "drizzle-orm";
import * as schema from "../src/lib/db/schema.ts";
import { handleBotHoneypotReleaseRequest } from "../src/routes/api/bot.honeypot-release.ts";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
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

async function freshDb() {
  const client = new PGlite();
  for (const migration of migrationFiles) {
    const contents = await readFile(join(root, "drizzle", migration), "utf8");
    await client.exec(contents.replaceAll("--> statement-breakpoint", ""));
  }
  return { client, db: drizzle(client, { schema }) };
}

function dependencies(db) {
  return {
    validateApiKey(request) {
      return request.headers.get("x-api-key") === "bot-to-portal-test-key"
        ? null
        : Response.json({ error: "Unauthorized" }, { status: 401 });
    },
    getDb: () => db,
    verificationState: schema.verificationState,
    auditLogs: schema.auditLogs,
  };
}

function request(body, key = "bot-to-portal-test-key") {
  return new Request("https://portal.test/api/bot/honeypot-release", {
    method: "POST",
    headers: { "content-type": "application/json", "x-api-key": key },
    body: JSON.stringify(body),
  });
}

test("honeypot release requires the bot-to-portal API key", async () => {
  const response = await handleBotHoneypotReleaseRequest(
    request({ guildId: "guild", userId: "user" }, "wrong-key"),
    dependencies({}),
  );
  assert.equal(response.status, 401);
});

test("honeypot release clears state without marking a token verified", async () => {
  const { client, db } = await freshDb();
  try {
    await db.insert(schema.verificationState).values({
      guildId: "guild",
      userId: "user",
      attempts: 3,
      lockedAt: new Date("2026-12-21T12:00:00.000Z"),
      cooldownUntil: new Date("2026-12-21T13:00:00.000Z"),
      lastReferenceId: "AX-TEST",
    });
    await db.insert(schema.verifyTokens).values({
      token: "pending-token",
      userId: "user",
      guildId: "guild",
      guildName: "Test Guild",
      expiresAt: new Date("2026-12-22T12:00:00.000Z"),
      status: "pending",
      used: false,
      referenceId: "AX-TEST",
    });

    const response = await handleBotHoneypotReleaseRequest(
      request({ guildId: "guild", userId: "user" }),
      dependencies(db),
    );
    const data = await response.json();
    assert.equal(response.status, 200);
    assert.deepEqual(data, { success: true, guildId: "guild", userId: "user" });

    const [state] = await db
      .select()
      .from(schema.verificationState)
      .where(
        and(
          eq(schema.verificationState.guildId, "guild"),
          eq(schema.verificationState.userId, "user"),
        ),
      );
    assert.equal(state.attempts, 0);
    assert.equal(state.lockedAt, null);
    assert.equal(state.cooldownUntil, null);
    assert.equal(state.lastReferenceId, null);

    const [token] = await db
      .select()
      .from(schema.verifyTokens)
      .where(eq(schema.verifyTokens.token, "pending-token"));
    assert.equal(token.status, "pending");
    assert.equal(token.used, false);

    const [audit] = await db.select().from(schema.auditLogs);
    assert.equal(audit.eventType, "HONEYPOT_STATE_RELEASED");
  } finally {
    await client.close();
  }
});
