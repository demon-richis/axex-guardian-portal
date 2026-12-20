import { createHmac } from "node:crypto";

export const HONEYPOT_WEIGHTS = {
  trapFieldFilled: 50,
  trapButtonUntrusted: 50,
  trapButtonTrusted: 25,
  webdriver: 40,
  tooFast: 30,
  noInteraction: 20,
  fillSpreadTiny: 20,
  legacyClientFlag: 20,
  vpn: 10,
  newAccount: 10,
} as const;

export const HONEYPOT_THRESHOLDS = {
  low: [70, 100],
  medium: [50, 80],
  high: [30, 60],
} as const;

export type HoneypotSensitivity = keyof typeof HONEYPOT_THRESHOLDS;
export type HoneypotBand = "none" | "flag" | "act";
export type HoneypotReason =
  | "trap_field_filled"
  | "trap_button_click"
  | "webdriver"
  | "too_fast"
  | "no_interaction"
  | "fill_spread_tiny"
  | "legacy_client_flag"
  | "vpn"
  | "new_account";

export type HoneypotScoreInput = {
  trapFieldCount?: number;
  trapButtonTrusted?: boolean;
  webdriver?: boolean;
  tooFast?: boolean;
  interactionCount?: number;
  fillSpreadTiny?: boolean;
  legacyClientFlag?: boolean;
  vpn?: boolean;
  newAccount?: boolean;
};

export function scoreHoneypot(
  input: HoneypotScoreInput,
  sensitivity: HoneypotSensitivity = "medium",
): { score: number; reasons: HoneypotReason[]; band: HoneypotBand; strongSignal: boolean } {
  const reasons: HoneypotReason[] = [];
  let score = 0;
  let base = 0;
  const fields = Math.max(0, Math.floor(input.trapFieldCount ?? 0));
  if (fields > 0) {
    base += Math.min(60, fields * HONEYPOT_WEIGHTS.trapFieldFilled);
    reasons.push("trap_field_filled");
  }
  if (input.trapButtonTrusted !== undefined) {
    base += input.trapButtonTrusted
      ? HONEYPOT_WEIGHTS.trapButtonTrusted
      : HONEYPOT_WEIGHTS.trapButtonUntrusted;
    reasons.push("trap_button_click");
  }
  if (input.webdriver) {
    base += HONEYPOT_WEIGHTS.webdriver;
    reasons.push("webdriver");
  }
  if (input.tooFast) {
    base += HONEYPOT_WEIGHTS.tooFast;
    reasons.push("too_fast");
  }
  if (input.interactionCount === 0) {
    base += HONEYPOT_WEIGHTS.noInteraction;
    reasons.push("no_interaction");
  }
  if (input.fillSpreadTiny) {
    base += HONEYPOT_WEIGHTS.fillSpreadTiny;
    reasons.push("fill_spread_tiny");
  }
  if (input.legacyClientFlag) {
    base += HONEYPOT_WEIGHTS.legacyClientFlag;
    reasons.push("legacy_client_flag");
  }
  score = base;
  if (base >= 30) {
    if (input.vpn) {
      score += HONEYPOT_WEIGHTS.vpn;
      reasons.push("vpn");
    }
    if (input.newAccount) {
      score += HONEYPOT_WEIGHTS.newAccount;
      reasons.push("new_account");
    }
  }
  score = Math.min(100, score);
  const [flag, act] = HONEYPOT_THRESHOLDS[sensitivity];
  const strongSignal = fields > 0 || input.trapButtonTrusted !== undefined;
  const band: HoneypotBand = score < flag ? "none" : score >= act && strongSignal ? "act" : "flag";
  return { score, reasons, band, strongSignal };
}

export const STATIC_TRAP_NAMES = ["field_a", "field_b", "trap_button"] as const;
let warnedMissingTrapSecret = false;

function trapSecret(env: NodeJS.ProcessEnv = process.env): string | null {
  const secret = env["TRAP_SECRET"]?.trim() || env["SESSION_SECRET"]?.trim();
  if (secret) return secret;
  if (!warnedMissingTrapSecret) {
    warnedMissingTrapSecret = true;
    console.warn("[portal] TRAP_SECRET/SESSION_SECRET unavailable; using static trap names");
  }
  return null;
}

export function deriveTrapNames(
  tokenOrSessionId: string,
  env: NodeJS.ProcessEnv = process.env,
): string[] {
  const secret = trapSecret(env);
  if (!secret) return [...STATIC_TRAP_NAMES];
  return [0, 1, 2].map((i) => {
    const hex = createHmac("sha256", secret).update(`${tokenOrSessionId}:trap:${i}`).digest("hex");
    return `a${hex.slice(0, 10)}`;
  });
}

export function effectiveHoneypotAction(
  action: "flag" | "quarantine" | "kick" | "ban",
  score: number,
) {
  return (action === "kick" || action === "ban") && score < 100 ? "quarantine" : action;
}
