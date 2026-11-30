import assert from "node:assert/strict";
import test from "node:test";
import {
  createOrbitSession,
  orbitPublicOrigin,
  verifyOrbitProof,
} from "../src/lib/orbit.server.ts";
import { riskSignalsFromIntelligence } from "../src/lib/intelligence-signals.server.ts";

test("intelligence recommendations become explicit critical and escalating signals", () => {
  const signals = riskSignalsFromIntelligence({
    recommendation: "challenge",
    reasons: ["BLOCKLIST_ABUSE"],
    breakdown: {
      network: { reasons: ["BLOCKLIST_ABUSE"], data: { flagged: true } },
      username: { reasons: ["SUSPICIOUS_USERNAME"] },
      alts: { reasons: ["SAME_IP_AS_FLAGGED"] },
    },
  });
  assert.equal(signals.blocklistHit, true);
  assert.equal(signals.knownBadIp, true);
  assert.equal(signals.confirmedAltOfBanned, true);
  assert.equal(signals.flaggedUserAlt, true);
  assert.equal(signals.suspiciousUsername, true);
});

test("Orbit separates API and public origins and retries failed network requests", async () => {
  const orbitEnvNames = [
    "ORBIT_API_URL",
    "ORBIT_BASE_URL",
    "ORBIT_PUBLIC_URL",
    "ORBIT_SIGNING_SECRET",
    "ORBIT_SITE_SECRET",
  ];
  const originalEnv = new Map(orbitEnvNames.map((name) => [name, process.env[name]]));
  const originalFetch = globalThis.fetch;
  const calls = [];
  process.env["ORBIT_API_URL"] = "https://orbit-api.example";
  process.env["ORBIT_PUBLIC_URL"] = "https://orbit.example";
  process.env["ORBIT_SIGNING_SECRET"] = "server-secret";
  delete process.env["ORBIT_BASE_URL"];
  delete process.env["ORBIT_SITE_SECRET"];
  globalThis.fetch = async (input, init) => {
    calls.push({ input: String(input), init });
    if (calls.length === 1) {
      throw Object.assign(new TypeError("fetch failed"), {
        cause: Object.assign(new Error("connection reset"), { code: "ECONNRESET" }),
      });
    }
    return Response.json(calls.length === 2 ? { session: "one-time-session" } : { success: true });
  };
  try {
    assert.equal(orbitPublicOrigin(), "https://orbit.example");
    assert.equal(await createOrbitSession("user-1", "guild-1"), "one-time-session");
    assert.equal(await verifyOrbitProof("proof-token", "user-1", "guild-1"), true);
    assert.deepEqual(
      calls.map(({ input }) => input),
      [
        "https://orbit-api.example/v1/session",
        "https://orbit-api.example/v1/session",
        "https://orbit-api.example/v1/siteverify",
      ],
    );
    for (const { init } of calls) {
      assert.equal(new Headers(init.headers).get("authorization"), "Bearer server-secret");
      assert.ok(init.signal instanceof AbortSignal);
    }
    assert.deepEqual(JSON.parse(calls[1].init.body), {
      userId: "user-1",
      guildId: "guild-1",
      difficulty: "high",
    });
    assert.deepEqual(JSON.parse(calls[2].init.body), {
      token: "proof-token",
      userId: "user-1",
      guildId: "guild-1",
    });
  } finally {
    globalThis.fetch = originalFetch;
    for (const [name, value] of originalEnv) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  }
});

test("Orbit retries server errors and reports the final HTTP reason", async () => {
  const originalUrl = process.env["ORBIT_API_URL"];
  const originalSecret = process.env["ORBIT_SIGNING_SECRET"];
  const originalFetch = globalThis.fetch;
  let calls = 0;
  process.env["ORBIT_API_URL"] = "https://orbit-api.example";
  process.env["ORBIT_SIGNING_SECRET"] = "server-secret";
  globalThis.fetch = async () => {
    calls += 1;
    return Response.json(
      { ok: false, reason: calls === 1 ? "unavailable" : "unauthorized" },
      { status: calls === 1 ? 503 : 401 },
    );
  };
  try {
    await assert.rejects(
      createOrbitSession("user-1", "guild-1"),
      /Orbit \/v1\/session request failed with HTTP 401 \(unauthorized\)/,
    );
    assert.equal(calls, 2);
  } finally {
    globalThis.fetch = originalFetch;
    if (originalUrl === undefined) delete process.env["ORBIT_API_URL"];
    else process.env["ORBIT_API_URL"] = originalUrl;
    if (originalSecret === undefined) delete process.env["ORBIT_SIGNING_SECRET"];
    else process.env["ORBIT_SIGNING_SECRET"] = originalSecret;
  }
});
