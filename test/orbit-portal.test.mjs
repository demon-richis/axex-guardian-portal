import assert from "node:assert/strict";
import test from "node:test";
import {
  createOrbitSession,
  isAuthorizedOrbitHealthRequest,
  orbitConfigurationPresence,
  orbitFailureCode,
  orbitHealthSnapshot,
  orbitPublicOrigin,
  OrbitIntegrationError,
  parseOrbitEnabled,
  validateOrbitConfiguration,
  verifyOrbitProof,
} from "../src/lib/orbit.server.ts";
import { riskSignalsFromIntelligence } from "../src/lib/intelligence-signals.server.ts";
import { Route as orbitHealthRoute } from "../src/routes/api/orbit-health.ts";

const ENV_NAMES = [
  "NODE_ENV",
  "ORBIT_ENABLED",
  "ORBIT_API_URL",
  "ORBIT_PUBLIC_URL",
  "ORBIT_BASE_URL",
  "ORBIT_SITE_SECRET",
  "ORBIT_SIGNING_SECRET",
  "CRON_SECRET",
];

async function withOrbitEnv(overrides, callback) {
  const originalEnv = new Map(ENV_NAMES.map((name) => [name, process.env[name]]));
  const originalFetch = globalThis.fetch;
  for (const name of ENV_NAMES) delete process.env[name];
  for (const [name, value] of Object.entries(overrides)) {
    if (value !== undefined) process.env[name] = value;
  }
  try {
    await callback();
  } finally {
    globalThis.fetch = originalFetch;
    for (const [name, value] of originalEnv) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  }
}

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

test("Orbit sends canonical site-secret auth and exact API payloads with normalized origins", async () => {
  await withOrbitEnv(
    {
      ORBIT_ENABLED: " YES ",
      ORBIT_API_URL: "https://orbit-api.example/",
      ORBIT_PUBLIC_URL: "https://orbit-widget.example/",
      ORBIT_SITE_SECRET: "site-secret-value-at-least-32-characters",
      ORBIT_SIGNING_SECRET: "different-portal-signing-secret-value",
    },
    async () => {
      const calls = [];
      globalThis.fetch = async (input, init) => {
        calls.push({ input: String(input), init });
        return Response.json(
          calls.length === 1 ? { ok: true, session: "one-time-session" } : { success: true },
        );
      };

      assert.equal(orbitPublicOrigin(), "https://orbit-widget.example");
      assert.equal(
        await createOrbitSession("123456789012345", "987654321098765"),
        "one-time-session",
      );
      assert.equal(
        await verifyOrbitProof("proof-token", "123456789012345", "987654321098765"),
        true,
      );
      assert.deepEqual(
        calls.map(({ input }) => input),
        ["https://orbit-api.example/v1/session", "https://orbit-api.example/v1/siteverify"],
      );
      for (const { init } of calls) {
        assert.equal(
          new Headers(init.headers).get("authorization"),
          "Bearer site-secret-value-at-least-32-characters",
        );
        assert.equal(init.signal.aborted, false);
      }
      assert.deepEqual(JSON.parse(calls[0].init.body), {
        userId: "123456789012345",
        guildId: "987654321098765",
        difficulty: "high",
      });
      assert.deepEqual(JSON.parse(calls[1].init.body), {
        token: "proof-token",
        userId: "123456789012345",
        guildId: "987654321098765",
      });
    },
  );
});

test("public widget URL does not depend on the API secret; missing site secret fails before fetch", async () => {
  await withOrbitEnv(
    {
      ORBIT_API_URL: "https://orbit-api.example",
      ORBIT_SIGNING_SECRET: "old-signing-secret-value-is-not-an-api-secret",
    },
    async () => {
      let calls = 0;
      globalThis.fetch = async () => {
        calls += 1;
        return Response.json({});
      };
      assert.equal(orbitPublicOrigin(), "https://orbit-api.example");
      await assert.rejects(createOrbitSession("123456789012345", "987654321098765"), (error) => {
        assert.ok(error instanceof OrbitIntegrationError);
        assert.equal(error.code, "env_missing:ORBIT_SITE_SECRET");
        return true;
      });
      assert.equal(calls, 0);
    },
  );
});

test("legacy base URL supplies both API and default public origins; enable flag accepts yes and 1", async () => {
  await withOrbitEnv(
    {
      ORBIT_ENABLED: "1",
      ORBIT_BASE_URL: "https://legacy-orbit.example///",
      ORBIT_SITE_SECRET: "site-secret-value-at-least-32-characters",
    },
    async () => {
      const calls = [];
      globalThis.fetch = async (input) => {
        calls.push(String(input));
        return Response.json({ ok: true, session: "fresh-session" });
      };
      assert.equal(parseOrbitEnabled(" YeS "), true);
      assert.equal(parseOrbitEnabled("0"), false);
      assert.equal(orbitPublicOrigin(), "https://legacy-orbit.example");
      assert.equal(await createOrbitSession("123456789012345", "987654321098765"), "fresh-session");
      assert.deepEqual(calls, ["https://legacy-orbit.example/v1/session"]);
      assert.equal(validateOrbitConfiguration().valid, true);
    },
  );
});

test("invalid enable flag and insecure production URL report exact config codes without network", async () => {
  await withOrbitEnv(
    {
      NODE_ENV: "production",
      ORBIT_ENABLED: "sometimes",
      ORBIT_API_URL: "http://localhost:8787",
      ORBIT_SITE_SECRET: "site-secret-value-at-least-32-characters",
    },
    async () => {
      let calls = 0;
      globalThis.fetch = async () => {
        calls += 1;
        return Response.json({});
      };
      assert.equal(validateOrbitConfiguration().code, "env_invalid:ORBIT_ENABLED");
      assert.throws(() => orbitPublicOrigin(), /env_invalid:ORBIT_API_URL/);
      await assert.rejects(createOrbitSession("123456789012345", "987654321098765"), {
        code: "env_invalid:ORBIT_API_URL",
      });
      assert.equal(calls, 0);
    },
  );
});

test("Orbit 401 is classified precisely and is not retried as a transient error", async () => {
  await withOrbitEnv(
    {
      ORBIT_API_URL: "https://orbit-api.example",
      ORBIT_SITE_SECRET: "site-secret-value-at-least-32-characters",
    },
    async () => {
      let calls = 0;
      globalThis.fetch = async () => {
        calls += 1;
        return Response.json({ ok: false, reason: "unauthorized" }, { status: 401 });
      };
      await assert.rejects(createOrbitSession("123456789012345", "987654321098765"), (error) => {
        assert.equal(orbitFailureCode(error), "orbit_http_401");
        assert.equal(error.statusCode, 401);
        return true;
      });
      assert.equal(calls, 1);
    },
  );
});

test("Orbit timeout retries once and retains a precise timeout reason", async () => {
  await withOrbitEnv(
    {
      ORBIT_API_URL: "https://orbit-api.example",
      ORBIT_SITE_SECRET: "site-secret-value-at-least-32-characters",
    },
    async () => {
      let calls = 0;
      globalThis.fetch = async () => {
        calls += 1;
        throw new DOMException("timed out", "TimeoutError");
      };
      await assert.rejects(createOrbitSession("123456789012345", "987654321098765"), (error) => {
        assert.equal(orbitFailureCode(error), "orbit_timeout");
        return true;
      });
      assert.equal(calls, 2);
    },
  );
});

test("Orbit rejects malformed JSON and logs no response-shaped fallback", async () => {
  await withOrbitEnv(
    {
      ORBIT_API_URL: "https://orbit-api.example",
      ORBIT_SITE_SECRET: "site-secret-value-at-least-32-characters",
    },
    async () => {
      globalThis.fetch = async () => new Response("{", { status: 200 });
      await assert.rejects(createOrbitSession("123456789012345", "987654321098765"), {
        code: "orbit_bad_json",
      });
    },
  );
});

test("protected health snapshot checks Orbit even when the site secret is missing", async () => {
  await withOrbitEnv(
    {
      ORBIT_ENABLED: "yes",
      ORBIT_API_URL: "https://orbit-api.example",
      ORBIT_SIGNING_SECRET: "old-signing-secret-value-is-not-an-api-secret",
    },
    async () => {
      let url = "";
      globalThis.fetch = async (input) => {
        url = String(input);
        return Response.json({ ok: true }, { status: 200 });
      };
      const snapshot = await orbitHealthSnapshot(globalThis.fetch);
      assert.equal(url, "https://orbit-api.example/health/live");
      assert.equal(snapshot.enabled, true);
      assert.equal(snapshot.configurationValid, false);
      assert.equal(snapshot.variables.siteSecret, false);
      assert.equal(snapshot.variables.signingSecret, true);
      assert.equal(snapshot.reachable, true);
      assert.equal(snapshot.status, 200);
      assert.ok(typeof snapshot.latencyMs === "number");
      assert.equal(JSON.stringify(snapshot).includes("old-signing-secret"), false);
      assert.equal("error" in snapshot, false);

      process.env["CRON_SECRET"] = "cron-token";
      const handler = orbitHealthRoute.options.server.handlers.GET;
      const authorized = await handler({
        request: new Request("https://portal.example/api/orbit-health", {
          headers: { authorization: "Bearer cron-token" },
        }),
      });
      assert.equal(authorized.status, 200);
      const healthResponse = await authorized.json();
      assert.equal(healthResponse.enabled, true);
      assert.equal(healthResponse.reachable, true);
      assert.equal(healthResponse.status, 200);
      const unauthorized = await handler({
        request: new Request("https://portal.example/api/orbit-health"),
      });
      assert.equal(unauthorized.status, 404);
      assert.equal(
        isAuthorizedOrbitHealthRequest(
          new Request("https://portal.example/api/orbit-health", {
            headers: { authorization: "Bearer cron-token" },
          }),
          undefined,
        ),
        false,
      );
      assert.deepEqual(orbitConfigurationPresence().siteSecret, false);
    },
  );
});
