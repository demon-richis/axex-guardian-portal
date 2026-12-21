import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import test from "node:test";
import {
  deriveTrapNames,
  effectiveHoneypotAction,
  scoreHoneypot,
} from "../src/lib/honeypot-score.server.ts";

test("scores each Honeypot signal with the specified weights", () => {
  assert.equal(scoreHoneypot({ trapFieldCount: 1 }).score, 50);
  assert.equal(scoreHoneypot({ trapFieldCount: 2 }).score, 60);
  assert.equal(scoreHoneypot({ trapFieldCount: 3 }).score, 60);
  assert.equal(scoreHoneypot({ trapButtonTrusted: false }).score, 50);
  assert.equal(scoreHoneypot({ trapButtonTrusted: true }).score, 25);
  assert.equal(scoreHoneypot({ webdriver: true }).score, 40);
  assert.equal(scoreHoneypot({ tooFast: true }).score, 30);
  assert.equal(scoreHoneypot({ interactionCount: 0 }).score, 20);
  assert.equal(scoreHoneypot({ fillSpreadTiny: true }).score, 20);
  assert.equal(scoreHoneypot({ legacyClientFlag: true }).score, 20);
});

test("a filled trap field scores exactly 50 without a legacy client flag", () => {
  const result = scoreHoneypot({ trapFieldCount: 1, legacyClientFlag: false });
  assert.equal(result.score, 50);
  assert.deepEqual(result.reasons, ["trap_field_filled"]);
});

test("a filled trap field with no interaction remains exactly 70", () => {
  const result = scoreHoneypot({ trapFieldCount: 1, interactionCount: 0 });
  assert.equal(result.score, 70);
  assert.deepEqual(result.reasons, ["trap_field_filled", "no_interaction"]);
});

test("applies amplifiers only after the base score reaches 30", () => {
  const weak = scoreHoneypot({ interactionCount: 0, vpn: true, newAccount: true });
  assert.equal(weak.score, 20);
  assert.deepEqual(weak.reasons, ["no_interaction"]);

  const amplified = scoreHoneypot({ webdriver: true, vpn: true, newAccount: true });
  assert.equal(amplified.score, 60);
  assert.deepEqual(amplified.reasons, ["webdriver", "vpn", "new_account"]);
});

test("uses sensitivity thresholds and requires a strong signal for act", () => {
  assert.equal(scoreHoneypot({ webdriver: true, tooFast: true }, "low").band, "flag");
  assert.equal(scoreHoneypot({ trapButtonTrusted: true, webdriver: true }, "medium").band, "flag");
  assert.equal(scoreHoneypot({ trapFieldCount: 1, webdriver: true }, "high").band, "act");
  assert.equal(scoreHoneypot({ trapFieldCount: 1 }, "high").band, "flag");

  const weakOnly = scoreHoneypot(
    {
      webdriver: true,
      tooFast: true,
      interactionCount: 0,
      fillSpreadTiny: true,
      legacyClientFlag: true,
    },
    "high",
  );
  assert.equal(weakOnly.score, 100);
  assert.equal(weakOnly.strongSignal, false);
  assert.equal(weakOnly.band, "flag");
});

test("derives stable per-session HMAC trap names and uses static fallback", () => {
  const env = { TRAP_SECRET: "test-secret", SESSION_SECRET: "fallback" };
  const first = deriveTrapNames("token-a", env);
  assert.deepEqual(
    first,
    [0, 1, 2].map((index) => {
      const hex = createHmac("sha256", "test-secret").update(`token-a:trap:${index}`).digest("hex");
      return `a${hex.slice(0, 10)}`;
    }),
  );
  assert.deepEqual(first, deriveTrapNames("token-a", env));
  assert.notDeepEqual(first, deriveTrapNames("token-b", env));
  assert.deepEqual(deriveTrapNames("token-a", {}), ["field_a", "field_b", "trap_button"]);
});

test("downgrades kick and ban below score 100", () => {
  assert.equal(effectiveHoneypotAction("kick", 99), "quarantine");
  assert.equal(effectiveHoneypotAction("ban", 99), "quarantine");
  assert.equal(effectiveHoneypotAction("kick", 100), "kick");
  assert.equal(effectiveHoneypotAction("ban", 100), "ban");
  assert.equal(effectiveHoneypotAction("flag", 20), "flag");
  assert.equal(effectiveHoneypotAction("quarantine", 20), "quarantine");
});
