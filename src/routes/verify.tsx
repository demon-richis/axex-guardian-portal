import { createFileRoute } from "@tanstack/react-router";
import { mapTurnstileError, shouldSubmitTurnstileToken } from "../lib/turnstile-client";
import {
  isRetryableOAuthError,
  mapOAuthErrorCode,
  mapVerificationErrorCode,
  type PublicErrorKind,
} from "../lib/public-errors";
import { loadingViewMode, stageStates } from "../lib/loading-stages";
import { AnimatePresence, motion } from "framer-motion";
import {
  BadgeCheck,
  Check,
  Hourglass,
  Lock,
  MessageCircle,
  ShieldX as ShieldXIcon,
  X,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { z } from "zod";
import type { TrapSignals } from "../lib/verification-callback-body";

import { SiteFooter } from "../lib/site-footer";

export const Route = createFileRoute("/verify")({
  validateSearch: z.object({
    token: z.string().optional(),
    auth: z.coerce.string().optional(),
    path: z.coerce.string().optional(),
    error: z.string().optional(),
    demo: z.coerce.string().optional(),
  }),
  head: () => ({
    meta: [
      { title: "Axex Verification — Secure Server Access" },
      {
        name: "description",
        content: "Verify your Discord account with Axex to gain access to the server.",
      },
      { property: "og:title", content: "Axex Verification" },
      { property: "og:description", content: "Secure Discord server verification by Axex." },
      { property: "og:type", content: "website" },
      { property: "og:image", content: "/brand/social/axex-og-1200x630.jpeg" },
      { name: "twitter:card", content: "summary" },
    ],
    links: [{ rel: "preconnect", href: "https://challenges.cloudflare.com" }],
  }),
  component: VerifyPage,
});

type Challenge = {
  challengeId: string;
  expiresAt: string;
  turnstileCData: string;
  trapNames: string[];
  mode?: "managed" | "interactive" | "orbit";
  orbitBaseUrl?: string;
};

const DEMO_CHALLENGE: Challenge = {
  challengeId: "demo-local",
  expiresAt: "",
  turnstileCData: "demo-local",
  trapNames: ["field_a", "field_b", "trap_button"],
};

type TokenInfo = {
  guildName: string;
  guildMemberCount: number;
  discordUser: { id: string; username: string; avatar: string | null; createdAt: string } | null;
  expiresAt?: string;
  status?: string;
  level?: "auto" | "low" | "medium" | "high" | "critical";
  completed?: boolean;
  pendingPassed?: boolean;
  reviewPending?: boolean;
  referenceId?: string | null;
  caseCode?: string | null;
  attempts?: number;
  maxAttempts?: number;
  cooldownUntil?: string | null;
  failureReason?: string | null;
  botAcknowledged?: boolean;
  botError?: string | null;
};
type ErrorKind = PublicErrorKind;
type Phase =
  "loading" | "auth" | "vpn" | "rules" | "captcha" | "cooldown" | "pending" | "done" | "error";

const ERRORS: Record<ErrorKind, [string, string]> = {
  invalid: ["Invalid Link", "This verification link is invalid or has expired."],
  used: ["Already Verified", "This link has already been used."],
  timeout: ["Time Expired", "You did not complete verification in time. Contact server staff."],
  lockout: ["Verification Locked", "Too many failed attempts — contact server staff"],
  auth: [
    "Discord authorization could not be completed",
    "Axex could not determine the exact reason. Try again, or contact server staff with your Case ID.",
  ],
  network: [
    "Security check unavailable",
    "We could not complete the network check. Try again in a moment; verification will not continue until it succeeds.",
  ],
  captchaUnavailable: [
    "Verification service unavailable",
    "The secure challenge provider is temporarily unavailable. No attempt was used; please try again shortly.",
  ],
  turnstileRateLimited: [
    "Too many requests",
    "Please wait a moment before trying the verification check again.",
  ],
  turnstileInvalidRequest: [
    "Security check was blocked",
    "The challenge request was invalid. Please refresh and try again.",
  ],
  turnstileIdentityMismatch: [
    "Session mismatch",
    "Your Discord session changed during verification. Please restart the check and sign back in.",
  ],
  turnstileExpired: [
    "Challenge expired",
    "The security challenge expired; please complete it again.",
  ],
  bot: [
    "Discord update is taking longer than usual",
    "Your verification was accepted, but Discord has not confirmed the role update yet. Contact a moderator with your reference code if the role does not appear shortly.",
  ],
  generic: [
    "Unexpected verification error",
    "Axex could not identify the exact cause. Try again, or contact server staff with your Case ID.",
  ],
  turnstileRetry: ["Check again", "Please complete the security check again."],
  orbitFailed: [
    "Verification failed",
    "Orbit could not confirm this challenge. You are still unverified; contact server staff if you believe this was a mistake.",
  ],
  authCancelled: [
    "Discord authorization cancelled",
    "Discord reported that authorization was denied. No verification result was submitted. You can try authorizing again.",
  ],
  authStateInvalid: [
    "Sign-in session expired",
    "Axex could not validate the sign-in session. Restart Discord authorization from your original verification link.",
  ],
  authCodeMissing: [
    "Discord sign-in response incomplete",
    "Discord did not return the temporary authorization code. Start authorization again.",
  ],
  authProviderRejected: [
    "Discord authorization failed",
    "Discord could not complete this authorization request. Try again later.",
  ],
  authTokenExchangeFailed: [
    "Discord sign-in could not be completed",
    "Discord rejected the temporary sign-in response. Restart authorization. If this continues, contact server staff.",
  ],
  authProfileLookupFailed: [
    "Could not load Discord account",
    "Discord authorization completed, but Axex could not retrieve your Discord profile. Try again.",
  ],
  authIdentityMismatch: [
    "Wrong Discord account",
    "This verification link was created for a different Discord account. Switch to the intended Discord account in your browser, then authorize again.",
  ],
  authTokenExpired: [
    "Verification link expired",
    "This verification link has expired. Ask a server administrator to issue a new verification link.",
  ],
  authTokenUsed: [
    "Verification link already used",
    "This verification link has already been completed or consumed. Ask server staff for a new link if you still need access.",
  ],
  authTokenInvalid: [
    "Invalid verification link",
    "This link does not match an active verification request. Use the latest link sent by your Discord server.",
  ],
  authConfiguration: [
    "Axex sign-in is misconfigured",
    "The portal could not start Discord authorization because its configuration is incomplete. Contact server staff.",
  ],
  authRateLimited: [
    "Too many sign-in attempts",
    "Please wait a moment before starting Discord authorization again.",
  ],
  authServiceUnavailable: [
    "Axex verification temporarily unavailable",
    "A required service did not respond. No verification result was submitted. Try again shortly.",
  ],
  authSessionMismatch: [
    "Verification session mismatch",
    "The browser session could not be matched to this verification request. Reopen the original verification link and authorize the intended Discord account.",
  ],
  authUnknown: [
    "Discord authorization could not be completed",
    "Axex could not determine the exact reason. Try authorizing again; if it happens again, share your Case ID with server staff.",
  ],
  rateLimited: [
    "Too many requests",
    "Please wait a moment before retrying this verification step.",
  ],
  serviceUnavailable: [
    "Verification service unavailable",
    "A required verification service is temporarily unavailable. Your verification could not continue. Try again shortly.",
  ],
  sessionMismatch: [
    "Verification session mismatch",
    "The Discord account or browser session no longer matches this verification request. Restart Discord authorization from the original link.",
  ],
  invalidRequest: [
    "Security request was rejected",
    "The verification request was incomplete or invalid. Refresh the original verification page and try again.",
  ],
  tokenExpired: [
    "Verification link expired",
    "This verification link has expired. Ask server staff to send you a new link.",
  ],
  tokenUsed: [
    "Verification link already used",
    "This verification link has already been used. Ask server staff for a new link if you still need access.",
  ],
};

function track(token: string, event: Parameters<typeof telemetryEvent>[1], detail?: string): void {
  if (!token || typeof navigator === "undefined") return;
  void telemetryEvent(token, event, detail);
}

async function telemetryEvent(token: string, event: string, detail?: string): Promise<void> {
  try {
    await fetch("/api/telemetry", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        token,
        event,
        detail,
        device: window.matchMedia("(max-width: 640px)").matches ? "mobile" : "desktop",
      }),
      keepalive: true,
    });
  } catch {
    // Telemetry must never interrupt verification.
  }
}

const VERIFICATION_REQUEST_TIMEOUT_MS = 25_000;
const ORBIT_SERVER_REQUEST_TIMEOUT_MS = 125_000;
const TURNSTILE_SCRIPT_SRC =
  "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";

type TurnstileApi = {
  render: (element: HTMLElement, options: Record<string, unknown>) => string;
  remove?: (id: string) => void;
  reset?: (id?: string) => void;
};

type TurnstileWindow = Window & { turnstile?: TurnstileApi };
type OrbitApi = {
  render: (
    element: HTMLElement,
    options: {
      theme: "auto";
      getSession: () => Promise<string>;
      onSuccess: (token: string) => void;
      onFail: (reason: string) => void;
      onError: () => void;
      onHelp: () => void;
    },
  ) => { destroy: () => void };
};
type OrbitWindow = Window & { AxexOrbit?: OrbitApi };

let turnstileScriptPromise: Promise<TurnstileApi> | null = null;
let orbitScriptPromise: Promise<OrbitApi> | null = null;

function loadOrbitScript(baseUrl: string): Promise<OrbitApi> {
  const orbitWindow = window as OrbitWindow;
  if (orbitWindow.AxexOrbit) return Promise.resolve(orbitWindow.AxexOrbit);
  if (orbitScriptPromise) return orbitScriptPromise;
  orbitScriptPromise = new Promise<OrbitApi>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = `${baseUrl}/widget/embed.js`;
    script.async = true;
    script.defer = true;
    const nonceSource = document.querySelector<HTMLScriptElement>("script[nonce]");
    if (nonceSource?.nonce) script.nonce = nonceSource.nonce;
    script.onload = () => {
      if (orbitWindow.AxexOrbit) resolve(orbitWindow.AxexOrbit);
      else reject(new Error("Orbit widget did not initialize"));
    };
    script.onerror = () => reject(new Error("Orbit widget failed to load"));
    document.head.appendChild(script);
  }).catch((error: unknown) => {
    document.querySelector<HTMLScriptElement>('script[src$="/widget/embed.js"]')?.remove();
    orbitScriptPromise = null;
    throw error;
  });
  return orbitScriptPromise;
}

function loadTurnstileScript(): Promise<TurnstileApi> {
  const turnstileWindow = window as TurnstileWindow;
  if (turnstileWindow.turnstile) return Promise.resolve(turnstileWindow.turnstile);
  if (turnstileScriptPromise) return turnstileScriptPromise;

  turnstileScriptPromise = new Promise<TurnstileApi>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(
      'script[src^="https://challenges.cloudflare.com/turnstile/"]',
    );
    const script = existing ?? document.createElement("script");
    const onLoad = () => {
      const api = turnstileWindow.turnstile;
      if (!api) {
        reject(new Error("Turnstile script loaded without exposing its API"));
        return;
      }
      resolve(api);
    };
    const onError = () => reject(new Error("Turnstile script failed to load"));

    script.addEventListener("load", onLoad, { once: true });
    script.addEventListener("error", onError, { once: true });
    if (!existing) {
      script.src = TURNSTILE_SCRIPT_SRC;
      script.async = true;
      script.defer = true;
      const nonceSource = document.querySelector<HTMLScriptElement>("script[nonce]");
      if (nonceSource?.nonce) script.nonce = nonceSource.nonce;
      document.head.appendChild(script);
    }
  }).catch((error: unknown) => {
    document
      .querySelector<HTMLScriptElement>(
        'script[src^="https://challenges.cloudflare.com/turnstile/"]',
      )
      ?.remove();
    turnstileScriptPromise = null;
    throw error;
  });

  return turnstileScriptPromise;
}

async function fetchVerification(
  input: RequestInfo | URL,
  init?: RequestInit,
  timeoutMs = VERIFICATION_REQUEST_TIMEOUT_MS,
): Promise<Response> {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(input, { ...init, signal: controller.signal });
  } finally {
    window.clearTimeout(timeout);
  }
}

const fade = {
  initial: { opacity: 0, y: 10 },
  animate: { opacity: 1, y: 0 },
  exit: { opacity: 0, y: -10 },
  transition: { duration: 0.3 },
};

function readAttemptCount(key: string): number {
  try {
    const stored = Number(window.localStorage.getItem(key) ?? 0);
    return Number.isFinite(stored) ? stored : 0;
  } catch (error) {
    console.error("[verify] Could not read local attempt count:", error);
    return 0;
  }
}

function writeAttemptCount(key: string, attempts: number): void {
  try {
    window.localStorage.setItem(key, String(attempts));
  } catch (error) {
    console.error("[verify] Could not save local attempt count:", error);
  }
}

function formatCountdown(seconds: number | null): string {
  if (seconds === null) return "calculating…";
  const safe = Math.max(0, seconds);
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const remaining = safe % 60;
  return hours > 0 ? `${hours}h ${minutes}m` : `${minutes}:${String(remaining).padStart(2, "0")}`;
}

function VerifyPage() {
  const { token = "", auth, error, demo } = Route.useSearch();
  const demoMode = demo === "1";
  const oauthReturn = Boolean(auth);
  const effectiveToken = demoMode ? "demo-local" : token;
  const [phase, setPhase] = useState<Phase>("loading");
  const [errorKind, setErrorKind] = useState<ErrorKind>("generic");
  const [info, setInfo] = useState<TokenInfo | null>(null);
  const [busy, setBusy] = useState(false);
  const [attempts, setAttempts] = useState(0);
  const [cooldownUntil, setCooldownUntil] = useState<string | null>(null);
  const [failureReason, setFailureReason] = useState<string | null>(null);
  const [secondsLeft, setSecondsLeft] = useState<number | null>(null);
  const [cooldownSeconds, setCooldownSeconds] = useState<number | null>(null);
  const [networkChecked, setNetworkChecked] = useState(false);
  const [challenge, setChallenge] = useState<Challenge | null>(null);
  const [turnstileSiteKey, setTurnstileSiteKey] = useState("");
  const [rulesAccepted, setRulesAccepted] = useState(false);

  const attemptKey = `axex:verify-attempts:${effectiveToken}`;

  useEffect(() => {
    void loadTurnstileScript().catch((loadError: unknown) => {
      console.error("[verify] Could not preload Turnstile:", loadError);
    });
  }, []);

  useEffect(() => {
    if (!token && !demoMode) return;
    const stored = readAttemptCount(attemptKey);
    console.log("[verify] Loaded local attempt count:", stored);
    setAttempts(stored);
  }, [attemptKey, demoMode, token]);

  useEffect(() => {
    if (!info?.expiresAt) return;
    const tick = () =>
      setSecondsLeft(
        Math.max(0, Math.ceil((new Date(info.expiresAt!).getTime() - Date.now()) / 1000)),
      );
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [info?.expiresAt]);

  useEffect(() => {
    if (!cooldownUntil) return;
    const tick = () =>
      setCooldownSeconds(
        Math.max(0, Math.ceil((new Date(cooldownUntil).getTime() - Date.now()) / 1000)),
      );
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [cooldownUntil]);

  useEffect(() => {
    console.log("[verify] Phase:", phase, { busy, hasUser: Boolean(info?.discordUser) });
  }, [busy, info?.discordUser, phase]);

  const fail = useCallback((k: ErrorKind) => {
    console.warn("[verify] Transitioning to error:", k);
    setErrorKind(k);
    setPhase("error");
  }, []);

  const requestChallenge = useCallback(async () => {
    setBusy(true);
    try {
      const challengeResponse = await fetchVerification("/api/challenge", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token }),
        cache: "no-store",
      });
      const challengeResult = (await challengeResponse.json().catch(() => null)) as {
        success?: boolean;
        challenge?: Challenge;
        siteKey?: string;
        challengeMode?: "managed" | "interactive" | "orbit";
        orbitBaseUrl?: string;
        error?: string;
      } | null;
      if (!challengeResponse.ok || !challengeResult?.success || !challengeResult.challenge) {
        fail(
          mapVerificationErrorCode(
            challengeResult?.error ??
              (challengeResponse.status >= 500 ? "challenge_unavailable" : "invalid_request"),
          ),
        );
        return;
      }
      setChallenge({
        ...challengeResult.challenge,
        mode: challengeResult.challengeMode ?? "managed",
        ...(challengeResult.orbitBaseUrl ? { orbitBaseUrl: challengeResult.orbitBaseUrl } : {}),
      });
      setTurnstileSiteKey(challengeResult.siteKey ?? "");
      setPhase("captcha");
    } finally {
      setBusy(false);
    }
  }, [fail, token]);

  const runIpCheck = useCallback(
    async (signal?: AbortSignal) => {
      console.log("[verify] Step 2: Starting IP check");
      setNetworkChecked(false);
      setChallenge(null);
      setTurnstileSiteKey("");
      setBusy(true);
      try {
        const response = await fetch(`/api/check-ip?token=${encodeURIComponent(token)}`, {
          cache: "no-store",
          ...(signal ? { signal } : {}),
        });
        console.log("[verify] IP check response:", response.status);
        const result = (await response.json().catch(() => null)) as {
          status?: string;
          isVPN?: boolean;
          type?: string | null;
          level?: TokenInfo["level"];
          error?: string;
        } | null;
        if (!response.ok) {
          fail(
            mapVerificationErrorCode(
              result?.error ??
                (response.status >= 500 ? "service_unavailable" : "network_check_unavailable"),
            ),
          );
          return;
        }
        if (!result) {
          fail("network");
          return;
        }
        console.log("[verify] IP check completed:", {
          status: result.status,
          isVPN: result.isVPN === true,
        });
        if (signal?.aborted) return;
        const level = result.level;
        if (level) {
          setInfo((current) => (current ? { ...current, level } : current));
        }
        if (result.status === "quarantined") {
          fail("lockout");
          return;
        }
        setNetworkChecked(true);
        if (result.status === "blocked" || result.isVPN) {
          track(token, "network_blocked");
          setPhase("vpn");
        } else if (result.status === "clear") {
          track(token, "network_clear");
          const level = result.level ?? info?.level ?? "low";
          if (level === "medium") {
            setRulesAccepted(false);
            setPhase("rules");
            return;
          }
          await requestChallenge();
        } else {
          track(token, "network_unavailable");
          fail("network");
        }
      } catch (error) {
        if (signal?.aborted) return;
        console.error("[verify] IP check failed; stopping verification:", error);
        track(token, "network_unavailable");
        fail("network");
      } finally {
        if (!signal?.aborted) setBusy(false);
      }
    },
    [fail, info?.level, requestChallenge, token],
  );

  const acknowledgeRules = useCallback(async () => {
    setBusy(true);
    try {
      const response = await fetchVerification("/api/rules/ack", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token }),
        cache: "no-store",
      });
      const result = (await response.json().catch(() => null)) as {
        success?: boolean;
        error?: string;
      } | null;
      if (!response.ok || !result?.success) {
        fail(mapVerificationErrorCode(result?.error ?? "service_unavailable"));
        return;
      }
      await requestChallenge();
    } catch (error) {
      console.error("[verify] Could not acknowledge server rules:", error);
      fail("serviceUnavailable");
    } finally {
      setBusy(false);
    }
  }, [fail, requestChallenge, token]);

  const startDemo = useCallback(() => {
    console.log("[verify] Demo started; moving to Step 2");
    setChallenge(DEMO_CHALLENGE);
    setPhase("captcha");
  }, []);

  useEffect(() => {
    console.log("[verify] Route initialized:", {
      hasToken: Boolean(token),
      authCompleted: auth === "1",
      hasError: Boolean(error),
      demoMode,
    });
    track(token, "page_opened");
    if (demoMode) {
      console.log("[verify] Demo mode: loading sample identity");
      setInfo({
        guildName: "Axex Demo Server",
        guildMemberCount: 1284,
        discordUser: {
          id: "80351110224678912",
          username: "demo_user",
          avatar: null,
          createdAt: "2018-01-01T00:00:00.000Z",
        },
      });
      console.log("[verify] Demo identity loaded; showing Step 1 after brief preparation");
      const id = window.setTimeout(() => setPhase("auth"), 400);
      return () => window.clearTimeout(id);
    }
    if (!token) return fail(error ? mapOAuthErrorCode(error) : "invalid");
    const controller = new AbortController();
    let active = true;
    const minimumPreparation = oauthReturn
      ? Promise.resolve()
      : new Promise<void>((resolve) => window.setTimeout(resolve, 400));
    (async () => {
      try {
        console.log("[verify] Validating verification token");
        const res = await fetch(`/api/verify/${encodeURIComponent(token)}`);
        console.log("[verify] Token validation response:", res.status);
        if (!res.ok) {
          return fail(
            res.status === 429
              ? "rateLimited"
              : res.status >= 500
                ? "serviceUnavailable"
                : "invalid",
          );
        }
        const data = (await res.json()) as TokenInfo & { valid: boolean; reason?: string };
        console.log("[verify] Token validation result:", {
          valid: data.valid,
          reason: data.reason,
          hasDiscordIdentity: Boolean(data.discordUser),
        });
        if (!active) return;
        if (!data.valid) {
          if (data.reason === "cooldown") {
            setAttempts(data.attempts ?? 0);
            setCooldownUntil(data.cooldownUntil ?? null);
            setFailureReason(data.failureReason ?? null);
            setPhase("cooldown");
            return;
          }
          return fail(mapVerificationErrorCode(data.reason ?? "invalid"));
        }
        setInfo(data);
        setAttempts(data.attempts ?? 0);
        await minimumPreparation;
        if (!active) return;
        if (data.completed || data.status === "completed") {
          track(token, "verification_completed");
          setPhase("done");
          return;
        }
        if (data.status === "bot_update_pending") {
          if (data.pendingPassed) setPhase("pending");
          else fail(data.attempts !== undefined && data.attempts >= 3 ? "lockout" : "generic");
          return;
        }
        if (error) return fail(mapOAuthErrorCode(error));
        if (auth && data.discordUser) {
          console.log("[verify] OAuth complete: identity found; moving from Step 1 to Step 2");
          await runIpCheck(controller.signal);
        } else if (auth) {
          console.error("[verify] OAuth returned without a bound Discord identity");
          fail("authSessionMismatch");
        } else {
          console.log("[verify] OAuth not complete; showing Step 1");
          setPhase("auth");
        }
      } catch (error) {
        if (!active) return;
        console.error("[verify] Initialization failed:", error);
        fail("serviceUnavailable");
      }
    })();
    return () => {
      active = false;
      controller.abort();
      console.log("[verify] Initialization cancelled or component unmounted");
    };
  }, [attemptKey, token, auth, error, demoMode, fail, oauthReturn, runIpCheck]);

  useEffect(() => {
    if (phase !== "pending" || demoMode || !token) return;
    let active = true;
    void (async () => {
      for (let index = 0; index < 45 && active; index += 1) {
        await new Promise((resolve) => window.setTimeout(resolve, 1000));
        if (!active) return;
        const response = await fetchVerification(
          `/api/verify/${encodeURIComponent(token)}`,
          { cache: "no-store" },
          5_000,
        ).catch(() => null);
        if (!active || !response?.ok) continue;
        const status = (await response.json()) as TokenInfo & { valid?: boolean };
        if (status.status === "completed") {
          setInfo((current) => (current ? { ...current, ...status } : current));
          track(token, "verification_completed");
          setPhase("done");
          return;
        }
        if (["locked", "blocked", "failed"].includes(status.status ?? "")) {
          fail(status.status === "locked" ? "lockout" : "generic");
          return;
        }
      }
      if (active) fail("bot");
    })();
    return () => {
      active = false;
    };
  }, [demoMode, fail, phase, token]);

  const submitAttempt = useCallback(
    async (
      turnstileToken: string,
      clickMs: number,
      honeypotTriggered = false,
      orbitFailure = false,
      trapSignals?: TrapSignals,
      trapValues?: Record<string, string>,
    ) => {
      console.log("[verify] Submitting Turnstile proof:", { honeypotTriggered });
      if (demoMode) {
        console.log("[verify] Demo result accepted locally");
        return { success: true, passed: turnstileToken === "dev-bypass" };
      }
      if (!orbitFailure && !shouldSubmitTurnstileToken(turnstileToken)) {
        console.log("[verify] Ignored empty Turnstile token before callback submission");
        return null;
      }
      const u = info?.discordUser;
      if (!challenge?.challengeId) return null;
      const response = await fetchVerification(
        "/api/callback",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            token,
            challengeId: challenge.challengeId,
            ...(orbitFailure
              ? { orbitFailure: true }
              : challenge.mode === "orbit"
                ? { orbitToken: turnstileToken }
                : { turnstileToken }),
            discordId: u?.id,
            discordTag: u?.username,
            discordAvatar: u?.avatar,
            clickMs,
            honeypotTriggered,
            trapSignals,
            trapValues,
          }),
        },
        challenge.mode === "orbit" || orbitFailure ? ORBIT_SERVER_REQUEST_TIMEOUT_MS : undefined,
      ).catch((requestError: unknown) => {
        console.error("[verify] Callback request failed:", requestError);
        return null;
      });
      if (!response) return { success: false, error: "network_request_failed" };
      console.log("[verify] Callback response:", response.status);
      track(token, response.ok ? "callback_sent" : "callback_failed");
      return (await response.json().catch((parseError: unknown) => {
        console.error("[verify] Could not parse callback response:", parseError);
        return { success: false, error: "response_unreadable" };
      })) as {
        success?: boolean;
        passed?: boolean;
        attempts?: number;
        maxAttempts?: number;
        status?: string;
        referenceId?: string | null;
        caseCode?: string | null;
        cooldownUntil?: string | null;
        failureReason?: string | null;
        locked?: boolean;
        error?: string;
        retryAfterSeconds?: number;
      } | null;
    },
    [challenge, demoMode, info, token],
  );

  const submitAnswer = useCallback(
    async (
      turnstileToken: string,
      clickMs: number,
      honeypotTriggered = false,
      orbitFailure = false,
      trapSignals?: TrapSignals,
      trapValues?: Record<string, string>,
    ): Promise<"retry" | void> => {
      const result = await submitAttempt(
        turnstileToken,
        clickMs,
        honeypotTriggered,
        orbitFailure,
        trapSignals,
        trapValues,
      );
      if (result?.success && result.passed) {
        console.log("[verify] Server accepted the challenge proof");
        if (result.status === "pending_review") {
          setInfo((current) => (current ? { ...current, reviewPending: true } : current));
        }
        track(token, "captcha_passed");
        if (result.status === "completed") {
          track(token, "verification_completed");
          setPhase("done");
        } else {
          setPhase("pending");
        }
        return;
      }

      console.log("[verify] Challenge proof was not accepted");
      track(
        token,
        result?.error === "network_check_unavailable" ? "network_unavailable" : "callback_failed",
      );

      const mappedError = mapTurnstileError(result?.error, result?.retryAfterSeconds);
      const publicErrorKind = mapVerificationErrorCode(result?.error);
      if (orbitFailure || publicErrorKind === "orbitFailed") {
        fail("orbitFailed");
        return;
      }
      if (publicErrorKind === "turnstileRetry" || mappedError.kind === "turnstileRetry")
        return "retry";
      const serverAttempts = result?.attempts ?? attempts;
      if (result?.success && serverAttempts > 0) {
        setAttempts(serverAttempts);
        writeAttemptCount(attemptKey, serverAttempts);
      }
      const maxAttempts = result?.maxAttempts ?? info?.maxAttempts ?? 3;
      if (result?.cooldownUntil && (result.attempts ?? 0) < maxAttempts) {
        setCooldownUntil(result.cooldownUntil);
        setFailureReason(result.failureReason ?? "Verification failed");
        setPhase("cooldown");
        return;
      }
      if (result?.locked || serverAttempts >= maxAttempts) {
        fail("lockout");
        return;
      }
      if (result?.error === "turnstile_unavailable") {
        fail("captchaUnavailable");
        return;
      }
      if (result?.error === "invalid_or_expired_challenge") {
        console.log("[verify] Reloading challenge after expiry or mismatch");
        void runIpCheck();
        return;
      }
      if (result?.error === "challenge_escalated") {
        console.log("[verify] Assurance level increased; loading the required challenge");
        void runIpCheck();
        return;
      }
      if (mappedError.kind === "turnstileRateLimited") {
        fail("turnstileRateLimited");
        return;
      }
      if (mappedError.kind === "turnstileInvalidRequest") {
        fail("turnstileInvalidRequest");
        return;
      }
      if (mappedError.kind === "turnstileIdentityMismatch") {
        fail("turnstileIdentityMismatch");
        return;
      }
      if (mappedError.kind === "captchaUnavailable") {
        fail("captchaUnavailable");
        return;
      }
      if (publicErrorKind !== "generic") {
        fail(publicErrorKind);
        return;
      }
      fail("generic");
    },
    [attemptKey, attempts, fail, info?.maxAttempts, runIpCheck, submitAttempt, token],
  );

  const handleTurnstileError = useCallback(
    (code: string) => {
      console.log(`[verify] Turnstile error: ${code}`);
      track(token, "turnstile_error", code);
      setErrorKind("captchaUnavailable");
      setPhase("error");
    },
    [token],
  );

  const step =
    phase === "auth" || phase === "vpn" || phase === "loading"
      ? 0
      : phase === "rules" || phase === "captcha" || phase === "cooldown" || phase === "pending"
        ? 1
        : 2;
  const user = info?.discordUser;
  const ageDays = user
    ? Math.floor((Date.now() - new Date(user.createdAt).getTime()) / 86400000)
    : null;
  const loading = phase === "loading" || (oauthReturn && busy);
  const loadingState = stageStates({
    linkValid: info !== null,
    authDone: Boolean(user),
    networkChecked,
    challengeReady: challenge !== null,
  });

  return (
    <main className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden bg-background px-4 py-10">
      <div className="pointer-events-none absolute -left-40 -top-40 h-[520px] w-[520px] rounded-full bg-[radial-gradient(circle,var(--red)_0%,transparent_70%)] opacity-[0.08]" />
      <div className="pointer-events-none absolute -bottom-40 -right-40 h-[520px] w-[520px] rounded-full bg-[radial-gradient(circle,var(--green)_0%,transparent_70%)] opacity-[0.06]" />

      <CardShell
        phase={phase}
        loadingContent={
          loading ? (
            <VerificationLoader
              oauthReturn={oauthReturn}
              stages={loadingState}
              user={user ?? null}
            />
          ) : undefined
        }
      >
        {phase !== "error" && phase !== "loading" && <Steps step={step} />}
        <AnimatePresence mode="wait">
          {phase === "error" && (
            <motion.div key="err" {...fade}>
              <ErrorAlert
                title={ERRORS[errorKind][0]}
                desc={ERRORS[errorKind][1]}
                referenceId={info?.caseCode ?? info?.referenceId ?? null}
                retryLabel={isRetryableOAuthError(errorKind) ? "Try Discord again" : "Check again"}
                onRetry={
                  isRetryableOAuthError(errorKind) && token
                    ? () =>
                        window.location.assign(
                          `/api/auth/discord?token=${encodeURIComponent(token)}`,
                        )
                    : errorKind === "network" ||
                        errorKind === "captchaUnavailable" ||
                        errorKind === "serviceUnavailable" ||
                        errorKind === "rateLimited" ||
                        errorKind === "turnstileRateLimited" ||
                        errorKind === "turnstileInvalidRequest" ||
                        errorKind === "turnstileIdentityMismatch" ||
                        errorKind === "turnstileExpired"
                      ? () => {
                          setPhase("captcha");
                          void runIpCheck();
                        }
                      : undefined
                }
              />
              {errorKind === "bot" && info?.botError && (
                <p className="mt-3 rounded-lg border border-border/70 bg-background/30 px-3 py-2 text-left text-[11px] text-muted-foreground">
                  Diagnostic: {info.botError}
                </p>
              )}
            </motion.div>
          )}

          {phase === "cooldown" && (
            <motion.div key="cooldown" {...fade} className="space-y-5 text-center">
              <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full border border-[var(--amber)]/40 bg-[var(--amber)]/10 text-2xl">
                <Hourglass aria-hidden="true" size={28} strokeWidth={1.8} />
              </div>
              <div>
                <h2 className="text-xl font-bold text-foreground">Verification paused</h2>
                <p className="mt-2 text-sm leading-6 text-muted-foreground">
                  Your verification was not accepted. You can try again after the cooldown.
                </p>
              </div>
              <div className="rounded-xl border border-[var(--amber)]/30 bg-[var(--amber)]/10 p-4 text-left">
                <p className="text-xs uppercase tracking-[0.18em] text-[var(--amber)]">Reason</p>
                <p className="mt-1 text-sm font-semibold text-foreground">
                  {failureReason === "WRONG_ANSWER"
                    ? "Wrong answer"
                    : failureReason === "TIMEOUT"
                      ? "Verification timed out"
                      : (failureReason ?? "Verification failed")}
                </p>
                <p className="mt-3 text-xs text-muted-foreground">
                  Attempt {Math.min(attempts, 3)} of 3 · You may retry in
                </p>
                <p className="mt-1 text-2xl font-bold text-foreground">
                  {formatCountdown(cooldownSeconds)}
                </p>
              </div>
              {(info?.caseCode ?? info?.referenceId) && (
                <ReferenceId
                  referenceId={(info.caseCode ?? info.referenceId) as string}
                  className="justify-center"
                />
              )}
              {cooldownSeconds === 0 ? (
                <PrimaryButton onClick={() => window.location.reload()}>
                  Try verification again
                </PrimaryButton>
              ) : (
                <p className="text-xs text-muted-foreground">
                  When the timer ends, press Verify again in Discord to get a new link.
                </p>
              )}
            </motion.div>
          )}

          {phase === "rules" && info && (
            <motion.div key="rules" {...fade} className="space-y-5">
              <Header info={info} />
              <div className="rounded-xl border border-border bg-[var(--surface)] p-4">
                <h2 className="text-lg font-bold text-foreground">Server rules acknowledgement</h2>
                <p className="mt-2 text-sm leading-6 text-muted-foreground">
                  Before the additional security check, confirm that you have read and agree to
                  follow this server's rules.
                </p>
                <label className="mt-4 flex cursor-pointer items-start gap-3 text-sm text-foreground">
                  <input
                    type="checkbox"
                    checked={rulesAccepted}
                    onChange={(event) => setRulesAccepted(event.currentTarget.checked)}
                    className="mt-1 h-4 w-4 accent-[var(--red)]"
                  />
                  <span>I have read and agree to follow the server rules.</span>
                </label>
              </div>
              <PrimaryButton onClick={acknowledgeRules} disabled={!rulesAccepted || busy}>
                Continue to security check
              </PrimaryButton>
              {(info.caseCode ?? info.referenceId) && (
                <ReferenceId
                  referenceId={(info.caseCode ?? info.referenceId) as string}
                  className="justify-center"
                />
              )}
            </motion.div>
          )}

          {(phase === "auth" || phase === "vpn") && info && (
            <motion.div key="auth" {...fade} className="space-y-4">
              <Header info={info} />
              {phase === "vpn" ? (
                <motion.div
                  initial={{ opacity: 0, y: -16 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.35 }}
                >
                  <div className="animate-[redglow_2s_ease-in-out_infinite] rounded-xl border border-destructive/40 bg-[var(--red-soft)] p-4">
                    <div className="flex gap-3">
                      <ShieldX />
                      <div>
                        <p className="text-sm font-semibold text-foreground">
                          VPN / Proxy Detected
                        </p>
                        <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                          We detected a VPN or proxy on your connection. Disable it completely, then
                          retry. Your link remains valid until it expires.
                        </p>
                      </div>
                    </div>
                  </div>
                </motion.div>
              ) : (
                <div className="flex items-center gap-3 rounded-xl border border-border bg-[var(--surface)] p-3">
                  <div className="relative flex h-11 w-11 items-center justify-center rounded-full bg-gradient-to-br from-[var(--red)]/40 to-[var(--green)]/20">
                    <div className="absolute inset-0 rounded-full backdrop-blur-md" />
                    <LockIcon />
                  </div>
                  <div>
                    <p className="text-sm italic text-muted-foreground">Authenticate to continue</p>
                    <p className="mt-0.5 flex items-center gap-1.5 text-[11px] text-muted-foreground">
                      <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[var(--red)]" />
                      Awaiting Discord login
                    </p>
                  </div>
                </div>
              )}
              <Stats
                items={[
                  [
                    "Account Age",
                    ageDays !== null ? `${ageDays} days` : "—",
                    ageDays !== null ? "g" : "n",
                  ],
                  ["Network", phase === "vpn" ? "VPN Detected" : "Pending", "r"],
                  ["Token", "Valid", "g"],
                  ["Status", phase === "vpn" ? "Blocked" : "Awaiting", "r"],
                ]}
              />
              {phase === "vpn" ? (
                <PrimaryButton onClick={runIpCheck} disabled={busy}>
                  I've disabled it — Retry Check
                </PrimaryButton>
              ) : demoMode ? (
                <PrimaryButton onClick={startDemo}>Start Demo Verification</PrimaryButton>
              ) : (
                <PrimaryButton
                  onClick={() => (
                    track(token, "oauth_started"),
                    (window.location.href = `/api/auth/discord?token=${encodeURIComponent(token)}`)
                  )}
                >
                  <DiscordIcon /> Continue with Discord
                </PrimaryButton>
              )}
              {secondsLeft !== null && (
                <p className="text-center text-[11px] text-muted-foreground">
                  Link expires in{" "}
                  <strong className={secondsLeft < 60 ? "text-[var(--amber)]" : "text-foreground"}>
                    {Math.floor(secondsLeft / 60)}:{String(secondsLeft % 60).padStart(2, "0")}
                  </strong>
                </p>
              )}
            </motion.div>
          )}

          {phase === "captcha" && info && user && challenge && (
            <motion.div key="captcha" {...fade}>
              <Captcha
                token={token}
                info={info}
                user={user}
                ageDays={ageDays ?? 0}
                challenge={challenge}
                siteKey={turnstileSiteKey}
                orbitBaseUrl={challenge.orbitBaseUrl}
                demoMode={demoMode}
                onSubmit={submitAnswer}
                onTurnstileError={handleTurnstileError}
              />
            </motion.div>
          )}

          {phase === "pending" && info && (
            <motion.div key="pending" {...fade} className="space-y-4 text-center">
              <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full border border-[var(--green)]/30 bg-[var(--green-soft)]">
                <span className="h-6 w-6 animate-spin rounded-full border-2 border-[var(--green)]/20 border-t-[var(--green)]" />
              </div>
              <h2 className="text-xl font-bold text-foreground">
                {info.reviewPending ? "Under review" : "Verification accepted"}
              </h2>
              <p className="text-sm leading-6 text-muted-foreground">
                {info.reviewPending
                  ? "Your challenge is complete. A server administrator must review your account before access is granted."
                  : "We are notifying Discord now. This usually takes a few seconds. Keep this tab open."}
              </p>
              {(info.caseCode ?? info.referenceId) && (
                <ReferenceId
                  referenceId={(info.caseCode ?? info.referenceId) as string}
                  className="justify-center"
                />
              )}
            </motion.div>
          )}

          {phase === "done" && info && (
            <motion.div
              key="done"
              {...fade}
              className="flex flex-col items-center py-4 text-center"
            >
              <BadgeCheck
                aria-hidden="true"
                className="h-16 w-16 text-[var(--green)]"
                strokeWidth={1.75}
              />
              <h2 className="mt-4 text-xl font-bold text-foreground">Verification Complete</h2>
              <p className="mt-1 text-sm text-muted-foreground">Welcome to {info.guildName}</p>
              <div className="mt-4 flex flex-wrap justify-center gap-2">
                {user && <Pill tone="g">@{user.username}</Pill>}
                <Pill tone="n">{info.guildName}</Pill>
                <Pill tone="g">Role granted</Pill>
              </div>
              <div className="my-5 h-px w-full bg-border" />
              <p className="text-sm text-muted-foreground">You may now close this tab.</p>
              <p className="mt-1 text-xs text-[var(--faint)]">
                Access has been granted to your account.
              </p>
              {(info.caseCode ?? info.referenceId) && (
                <ReferenceId
                  referenceId={(info.caseCode ?? info.referenceId) as string}
                  className="mt-2 justify-center"
                />
              )}
              <div className="mt-5 flex w-full gap-2">
                <a
                  href="https://discord.com/app"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex min-h-11 flex-1 items-center justify-center rounded-xl bg-[var(--green)]/20 px-3 text-sm font-semibold text-foreground hover:bg-[var(--green)]/30"
                >
                  Open Discord
                </a>
                <a
                  href="/support"
                  className="flex min-h-11 items-center justify-center rounded-xl border border-border px-3 text-sm font-semibold text-muted-foreground hover:bg-accent"
                >
                  Support
                </a>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </CardShell>

      <SiteFooter className="relative mt-6 flex flex-wrap justify-center gap-x-3 gap-y-1 text-center text-[11px] text-[var(--faint)]">
        <span>Secured by Axex • Your IP is checked privately</span>
        <a
          href="/legal/portal/privacy"
          className="underline underline-offset-2 hover:text-foreground"
        >
          Privacy
        </a>
        <a href="/support" className="underline underline-offset-2 hover:text-foreground">
          Having trouble?
        </a>
      </SiteFooter>
    </main>
  );
}

function CardShell({
  children,
  phase,
  loadingContent,
}: {
  children: React.ReactNode;
  phase: Phase;
  loadingContent?: React.ReactNode;
}) {
  return (
    <div
      data-phase={phase}
      className="relative w-full max-w-[400px] overflow-hidden rounded-2xl border border-border bg-card p-6 shadow-[0_1px_2px_rgba(0,0,0,0.6),0_12px_32px_rgba(0,0,0,0.55),0_40px_100px_rgba(220,38,38,0.08)]"
    >
      <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-[var(--red)] via-[var(--green)] to-transparent" />
      {loadingContent ?? children}
      <nav
        aria-label="Legal"
        className="mt-5 flex justify-center gap-3 border-t border-border/70 pt-4 text-[11px] text-muted-foreground"
      >
        <a
          href="/legal/portal/terms"
          className="underline underline-offset-2 hover:text-foreground"
        >
          Terms
        </a>
        <a
          href="/legal/portal/privacy"
          className="underline underline-offset-2 hover:text-foreground"
        >
          Privacy
        </a>
      </nav>
    </div>
  );
}

const LOADING_STAGE_LABELS = [
  "Checking your link",
  "Checking your network",
  "Loading the human check",
] as const;

function VerificationLoader({
  oauthReturn,
  stages,
  user,
}: {
  oauthReturn: boolean;
  stages: ReturnType<typeof stageStates>;
  user: NonNullable<TokenInfo["discordUser"]> | null;
}) {
  if (loadingViewMode(oauthReturn) === "compact") {
    return (
      <div
        role="status"
        aria-live="polite"
        aria-busy="true"
        className="flex min-h-14 items-center justify-center gap-3"
      >
        <span
          aria-hidden="true"
          className="h-5 w-5 animate-spin rounded-full border-2 border-[var(--green)]/20 border-t-[var(--green)]"
        />
        <span className="text-sm font-medium text-foreground">Checking your link...</span>
      </div>
    );
  }

  const descriptions = [
    user ? `Signed in as @${user.username}` : LOADING_STAGE_LABELS[0],
    LOADING_STAGE_LABELS[1],
    LOADING_STAGE_LABELS[2],
  ];
  const avatar = user
    ? user.avatar
      ? `https://cdn.discordapp.com/avatars/${user.id}/${user.avatar}.png?size=64`
      : `https://cdn.discordapp.com/embed/avatars/${Number(BigInt(user.id) >> 22n) % 6}.png`
    : null;

  return (
    <div aria-live="polite" aria-busy="true" className="space-y-3 py-1">
      {LOADING_STAGE_LABELS.map((label, index) => {
        const state = stages[index] ?? "pending";
        return (
          <div
            key={label}
            aria-current={state === "active" ? "step" : undefined}
            className={`flex min-h-12 items-center gap-3 rounded-xl border px-3 py-2 ${
              state === "active"
                ? "border-[var(--green)]/30 bg-[var(--green-soft)]"
                : state === "done"
                  ? "border-[var(--surface-border)] bg-[var(--surface)]"
                  : "border-transparent bg-[var(--surface)] opacity-55"
            }`}
          >
            {index === 0 && state === "done" && avatar ? (
              <img
                src={avatar}
                alt=""
                className="h-8 w-8 shrink-0 rounded-full border border-[var(--green)]/25"
              />
            ) : (
              <span
                aria-hidden="true"
                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                  state === "done"
                    ? "bg-[var(--green-soft)] text-[var(--green-text)]"
                    : state === "active"
                      ? "border border-[var(--green)]/50 text-[var(--green)]"
                      : "bg-[var(--pill)] text-muted-foreground"
                }`}
              >
                {state === "done" ? (
                  <Check aria-hidden="true" size={16} strokeWidth={2} />
                ) : state === "active" ? (
                  <span className="h-2 w-2 animate-pulse rounded-full bg-[var(--green)]" />
                ) : (
                  index + 1
                )}
              </span>
            )}
            <span
              className={`min-w-0 text-sm ${
                state === "active"
                  ? "font-semibold text-foreground"
                  : state === "done"
                    ? "font-medium text-foreground"
                    : "font-medium text-muted-foreground"
              }`}
            >
              {descriptions[index]}
            </span>
          </div>
        );
      })}
    </div>
  );
}

function Steps({ step }: { step: number }) {
  const labels = ["Auth", "Verify", "Done"];
  return (
    <div className="mb-5">
      <div className="flex items-center">
        {labels.map((l, i) => (
          <div key={l} className="flex flex-1 items-center last:flex-none">
            <div
              className={`rounded-full px-3 py-1 text-[11px] font-medium transition-all duration-200 ${
                i <= step
                  ? "bg-gradient-to-r from-[var(--red)] to-[var(--green)] text-foreground"
                  : "bg-[var(--pill)] text-muted-foreground"
              }`}
            >
              {l}
            </div>
            {i < labels.length - 1 && (
              <div className="mx-2 h-px flex-1 bg-[var(--pill)]">
                <motion.div
                  className="h-px bg-gradient-to-r from-[var(--red)] to-[var(--green)]"
                  animate={{ width: i < step ? "100%" : "0%" }}
                  transition={{ duration: 0.4 }}
                />
              </div>
            )}
          </div>
        ))}
      </div>
      <p className="mt-2 text-[11px] text-muted-foreground" aria-live="polite">
        Step {step + 1} of 3 — {["Discord authentication", "Human verification", "Complete"][step]}
      </p>
    </div>
  );
}

function Header({ info }: { info: TokenInfo }) {
  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <img
          src="/brand/axex-logo.jpeg"
          alt="Axex logo"
          width={36}
          height={36}
          className="h-9 w-9 rounded-lg"
        />
        <span className="text-sm font-semibold text-foreground">Axex</span>
        <span className="ml-auto rounded-full border border-[var(--green)]/25 bg-[var(--green-soft)] px-2 py-0.5 text-[10px] font-medium uppercase tracking-wider text-[var(--green-text)]">
          Secure
        </span>
      </div>
      <div className="flex items-center gap-3 rounded-xl border border-border bg-[var(--red-soft)] p-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[var(--pill)] text-sm font-bold text-foreground">
          {info.guildName.slice(0, 1)}
        </div>
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-foreground">{info.guildName}</p>
          <p className="text-[11px] text-muted-foreground">
            {info.guildMemberCount.toLocaleString()} members • Verification required
          </p>
        </div>
      </div>
    </div>
  );
}

function Stats({ items }: { items: [string, string, "g" | "r" | "a" | "n"][] }) {
  const tone = {
    g: "text-[var(--green-text)]",
    r: "text-[var(--red-text)]",
    a: "text-[var(--amber)]",
    n: "text-foreground",
  };
  return (
    <div className="grid grid-cols-2 gap-2">
      {items.map(([label, value, t]) => (
        <div
          key={label}
          className="rounded-[10px] border border-[var(--surface-border)] bg-[var(--surface)] px-3 py-2.5"
        >
          <p className="text-[10px] uppercase tracking-[0.8px] text-[var(--faint-2)]">{label}</p>
          <p
            className={`mt-0.5 text-[12.5px] font-medium transition-colors duration-200 ${tone[t]}`}
          >
            {value}
          </p>
        </div>
      ))}
    </div>
  );
}

function PrimaryButton({
  children,
  onClick,
  disabled,
}: {
  children: React.ReactNode;
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="relative flex min-h-11 w-full items-center justify-center gap-2 overflow-hidden rounded-xl border border-[var(--red)]/25 bg-gradient-to-r from-[#450a0a] to-[#1a2e00] px-4 py-3 text-sm font-semibold text-foreground transition-all duration-200 hover:brightness-125 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--green)] disabled:opacity-60"
    >
      {children}
      <span className="absolute inset-x-6 bottom-0 h-px bg-[var(--green)]/30" />
    </button>
  );
}

function Pill({ children, tone }: { children: React.ReactNode; tone: "g" | "n" }) {
  return (
    <span
      className={`rounded-full border px-2.5 py-1 text-[11px] font-medium ${
        tone === "g"
          ? "border-[var(--green)]/25 bg-[var(--green-soft)] text-[var(--green-text)]"
          : "border-[var(--surface-border)] bg-[var(--surface)] text-muted-foreground"
      }`}
    >
      {children}
    </span>
  );
}

function Captcha({
  token,
  info,
  user,
  ageDays,
  challenge,
  siteKey,
  orbitBaseUrl,
  demoMode,
  onSubmit,
  onTurnstileError,
}: {
  token: string;
  info: TokenInfo;
  user: NonNullable<TokenInfo["discordUser"]>;
  ageDays: number;
  challenge: Challenge;
  siteKey: string;
  orbitBaseUrl?: string | undefined;
  demoMode: boolean;
  onSubmit: (
    turnstileToken: string,
    clickMs: number,
    honeypotTriggered?: boolean,
    orbitFailure?: boolean,
    trapSignals?: TrapSignals,
    trapValues?: Record<string, string>,
  ) => Promise<"retry" | void>;
  onTurnstileError?: (code: string) => void;
}) {
  const honeypotTriggered = useRef(false);
  const trapMountedAt = useRef(Date.now());
  const trapInteractionCount = useRef(0);
  const trapFilledAt = useRef<number[]>([]);
  const trapFilledNames = useRef<string[]>([]);
  const trapButtonClicked = useRef<{ isTrusted: boolean } | undefined>(undefined);
  const trapValues = useRef<Record<string, string>>({});
  const trapContainerRef = useRef<HTMLDivElement>(null);
  const [challengeExpired, setChallengeExpired] = useState(false);
  const [retryRequired, setRetryRequired] = useState(false);
  const widgetRef = useRef<HTMLDivElement>(null);
  const widgetId = useRef<string | null>(null);
  const orbitWidgetRef = useRef<{ destroy: () => void } | null>(null);
  const startedAt = useRef(Date.now());
  const done = useRef(false);
  const trapSignals = useCallback(
    (): TrapSignals => ({
      ...(trapFilledNames.current.length
        ? { trapFieldFilled: [...new Set(trapFilledNames.current)].slice(0, 4) }
        : {}),
      ...(trapButtonClicked.current ? { trapButtonClicked: trapButtonClicked.current } : {}),
      webdriver: typeof navigator !== "undefined" && navigator.webdriver === true,
      interactionCount: Math.min(100, trapInteractionCount.current),
      mountToSubmitMs: Math.min(900_000, Math.max(0, Date.now() - trapMountedAt.current)),
      ...(trapFilledAt.current.length > 1
        ? {
            fieldFillSpreadMs: Math.min(
              900_000,
              Math.max(...trapFilledAt.current) - Math.min(...trapFilledAt.current),
            ),
          }
        : {}),
    }),
    [],
  );
  const submitWithTrapSignals = useCallback(
    (proof: string, clickMs: number, orbitFailure = false) => {
      const currentValues = { ...trapValues.current };
      const inputs = trapContainerRef.current?.querySelectorAll("input") ?? [];
      for (const input of Array.from(inputs).slice(0, 3)) {
        currentValues[input.name] = input.value.slice(0, 200);
      }
      trapValues.current = currentValues;
      return onSubmit(
        proof,
        clickMs,
        honeypotTriggered.current,
        orbitFailure,
        trapSignals(),
        currentValues,
      );
    },
    [onSubmit, trapSignals],
  );

  const avatar = user.avatar
    ? `https://cdn.discordapp.com/avatars/${user.id}/${user.avatar}.png?size=128`
    : `https://cdn.discordapp.com/embed/avatars/${Number(BigInt(user.id) >> 22n) % 6}.png`;

  useEffect(() => {
    if (challenge.mode === "orbit") {
      if (!orbitBaseUrl || !widgetRef.current) return;
      let active = true;
      void loadOrbitScript(orbitBaseUrl)
        .then((orbit) => {
          if (!active || !widgetRef.current || done.current) return;
          orbitWidgetRef.current = orbit.render(widgetRef.current, {
            theme: "auto",
            getSession: async () => {
              const response = await fetchVerification(
                "/api/orbit/session",
                {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ token }),
                  cache: "no-store",
                },
                ORBIT_SERVER_REQUEST_TIMEOUT_MS,
              );
              const result = (await response.json().catch(() => null)) as {
                success?: boolean;
                session?: string;
              } | null;
              if (!response.ok || !result?.success || !result.session) {
                throw new Error("Orbit session is unavailable");
              }
              return result.session;
            },
            onSuccess: (proof) => {
              if (done.current) return;
              done.current = true;
              setRetryRequired(false);
              void submitWithTrapSignals(proof, Date.now() - startedAt.current).then((result) => {
                if (result !== "retry") return;
                done.current = false;
                setRetryRequired(true);
              });
            },
            onFail: (reason: string) => {
              if (reason === "cancelled") {
                setRetryRequired(true);
                return;
              }
              if (done.current) return;
              done.current = true;
              void submitWithTrapSignals("", Date.now() - startedAt.current, true);
            },
            onError: () => onTurnstileError?.("orbit_service_unavailable"),
            onHelp: () => setRetryRequired(true),
          });
        })
        .catch((loadError: unknown) => {
          if (!active) return;
          console.error("[verify] Could not initialize Orbit:", loadError);
          onTurnstileError?.("orbit_script_load_failed");
        });

      return () => {
        active = false;
        orbitWidgetRef.current?.destroy();
        orbitWidgetRef.current = null;
        done.current = false;
      };
    }
    if (demoMode || !siteKey || !widgetRef.current) return;
    let active = true;
    void loadTurnstileScript()
      .then((turnstile) => {
        if (!active || !widgetRef.current || done.current) return;
        widgetId.current = turnstile.render(widgetRef.current, {
          sitekey: siteKey,
          action: "axex_verify",
          cData: challenge.turnstileCData,
          callback: (token: string) => {
            if (done.current) return;
            done.current = true;
            setChallengeExpired(false);
            setRetryRequired(false);
            void submitWithTrapSignals(token, Date.now() - startedAt.current).then((result) => {
              if (result !== "retry") return;
              done.current = false;
              setRetryRequired(true);
              if (widgetId.current && turnstile.reset) {
                turnstile.reset(widgetId.current);
              }
            });
          },
          "expired-callback": () => {
            if (done.current) return;
            setChallengeExpired(true);
            if (widgetId.current && turnstile.reset) {
              turnstile.reset(widgetId.current);
            }
          },
          "error-callback": (code: string) => {
            if (done.current) return;
            done.current = true;
            onTurnstileError?.(code);
          },
        });
      })
      .catch((loadError: unknown) => {
        if (!active) return;
        console.error("[verify] Could not initialize Turnstile:", loadError);
        onTurnstileError?.("script_load_failed");
      });

    return () => {
      active = false;
      const turnstile = (window as TurnstileWindow).turnstile;
      if (widgetId.current && turnstile?.remove) {
        turnstile.remove(widgetId.current);
      }
      widgetId.current = null;
      done.current = false;
    };
  }, [
    challenge.mode,
    challenge.turnstileCData,
    demoMode,
    submitWithTrapSignals,
    onTurnstileError,
    orbitBaseUrl,
    siteKey,
    token,
  ]);

  return (
    <motion.div className="space-y-4">
      <div
        aria-hidden="true"
        inert
        ref={trapContainerRef}
        className="pointer-events-none absolute -left-[10000px] top-auto h-px w-px overflow-hidden"
        data-trap-container="true"
      >
        <input
          id={`trap-${challenge.trapNames[0]}`}
          aria-label={`Verification field ${challenge.trapNames[0]}`}
          name={challenge.trapNames[0]}
          type="text"
          tabIndex={-1}
          autoComplete="off"
          data-lpignore="true"
          data-1p-ignore="true"
          data-form-type="other"
          onInput={(event) => {
            const value = event.currentTarget.value;
            trapValues.current[event.currentTarget.name] = value.slice(0, 200);
            trapInteractionCount.current += 1;
            if (value.trim()) {
              honeypotTriggered.current = true;
              if (!trapFilledNames.current.includes(event.currentTarget.name))
                trapFilledNames.current.push(event.currentTarget.name);
              trapFilledAt.current.push(Date.now());
            }
          }}
        />
        <input
          id={`trap-${challenge.trapNames[1]}`}
          aria-label={`Verification field ${challenge.trapNames[1]}`}
          name={challenge.trapNames[1]}
          type="text"
          tabIndex={-1}
          autoComplete="off"
          data-lpignore="true"
          data-1p-ignore="true"
          data-form-type="other"
          onInput={(event) => {
            const value = event.currentTarget.value;
            trapValues.current[event.currentTarget.name] = value.slice(0, 200);
            trapInteractionCount.current += 1;
            if (value.trim()) {
              honeypotTriggered.current = true;
              if (!trapFilledNames.current.includes(event.currentTarget.name))
                trapFilledNames.current.push(event.currentTarget.name);
              trapFilledAt.current.push(Date.now());
            }
          }}
        />
        <button
          type="button"
          id={`trap-${challenge.trapNames[2]}`}
          aria-label={`Verification action ${challenge.trapNames[2]}`}
          data-trap-name={challenge.trapNames[2]}
          tabIndex={-1}
          onClick={(event) => {
            trapInteractionCount.current += 1;
            honeypotTriggered.current = true;
            trapButtonClicked.current = { isTrusted: event.isTrusted };
          }}
        >
          Skip verification
        </button>
      </div>
      <div className="flex items-center gap-3 rounded-xl border border-border bg-[var(--surface)] p-3">
        <img
          src={avatar}
          alt={user.username}
          className="h-11 w-11 rounded-full border border-[var(--red)]/15"
        />
        <div>
          <p className="text-sm font-bold text-foreground">{user.username}</p>
          <p className="text-[11px] text-muted-foreground">
            Created{" "}
            {new Date(user.createdAt).toLocaleDateString(undefined, {
              year: "numeric",
              month: "short",
              day: "numeric",
            })}
          </p>
        </div>
      </div>

      <Stats
        items={[
          ["Account Age", `${ageDays} days`, "g"],
          ["Network", "Clean", "g"],
          ["Token", "Valid", "g"],
          ["Status", "Verifying", "a"],
        ]}
      />

      <div>
        <p className="text-[10px] uppercase tracking-[0.8px] text-[var(--faint-2)]">
          Human Verification
        </p>
        <p className="mt-1.5 text-sm text-foreground">Complete the security check to continue.</p>
        {demoMode ? (
          <PrimaryButton onClick={() => void submitWithTrapSignals("dev-bypass", 0)}>
            Complete demo verification
          </PrimaryButton>
        ) : challenge.mode === "orbit" && orbitBaseUrl ? (
          <>
            <div ref={widgetRef} className="mt-3 flex min-h-[72px] justify-center" />
            <a
              href="/legal/orbit/privacy"
              className="mt-2 block text-center text-[11px] text-muted-foreground underline underline-offset-2 hover:text-foreground"
            >
              AxexOrbit privacy
            </a>
          </>
        ) : siteKey ? (
          <div ref={widgetRef} className="mt-3 flex min-h-[65px] justify-center" />
        ) : (
          <p role="alert" className="mt-3 text-center text-xs text-destructive">
            The verification provider is unavailable. Please try again later.
          </p>
        )}
        {challengeExpired && (
          <p className="mt-3 text-center text-xs text-[var(--amber)]">
            Challenge expired, please complete it again.
          </p>
        )}
        {retryRequired && (
          <p
            role="status"
            aria-live="polite"
            className="mt-3 text-center text-xs text-muted-foreground"
          >
            Please complete the check again.
          </p>
        )}
      </div>
      <p className="text-center text-[11px] text-[var(--faint)]">Verifying for {info.guildName}</p>
    </motion.div>
  );
}

function ErrorAlert({
  title,
  desc,
  referenceId,
  onRetry,
  retryLabel = "Check again",
}: {
  title: string;
  desc: string;
  referenceId?: string | null;
  onRetry?: (() => void) | undefined;
  retryLabel?: string;
}) {
  return (
    <div className="flex flex-col items-center py-4 text-center">
      <div className="flex h-14 w-14 items-center justify-center rounded-full border border-[var(--red)]/30 bg-[var(--red-soft)]">
        <X aria-hidden="true" className="h-6 w-6 text-[var(--red)]" strokeWidth={2.25} />
      </div>
      <div
        role="alert"
        className="mt-5 w-full rounded-xl border border-destructive/40 bg-[var(--red-soft)] p-4 text-left"
      >
        <p className="text-sm font-semibold text-foreground">{title}</p>
        <p className="mt-1 text-xs text-muted-foreground">{desc}</p>
        {referenceId && (
          <ReferenceId
            referenceId={referenceId}
            className="mt-3 w-full justify-between rounded-lg border border-border/70 bg-background/30 px-3 py-2"
          />
        )}
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="mt-4 min-h-11 rounded-lg border border-[var(--red)]/30 px-3 text-xs font-semibold text-foreground hover:bg-[var(--red-soft)]"
          >
            {retryLabel}
          </button>
        )}
        <a
          href="/support"
          className="mt-3 inline-block text-xs font-semibold text-[var(--green-text)] underline underline-offset-2"
        >
          Having trouble?
        </a>
      </div>
    </div>
  );
}

async function copyReferenceId(referenceId: string): Promise<boolean> {
  try {
    if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(referenceId);
      return true;
    }
  } catch {
    // Fall back to execCommand if the clipboard API is unavailable or rejected.
  }

  let input: HTMLTextAreaElement | null = null;
  try {
    input = document.createElement("textarea");
    input.value = referenceId;
    input.readOnly = true;
    input.className = "fixed -left-[10000px] top-0";
    document.body.appendChild(input);
    input.select();
    return document.execCommand("copy");
  } catch {
    return false;
  } finally {
    input?.remove();
  }
}

function ReferenceId({ referenceId, className = "" }: { referenceId: string; className?: string }) {
  const [copied, setCopied] = useState(false);
  const resetTimer = useRef<number | null>(null);

  useEffect(
    () => () => {
      if (resetTimer.current !== null) window.clearTimeout(resetTimer.current);
    },
    [],
  );

  const copy = async () => {
    if (!(await copyReferenceId(referenceId))) return;
    setCopied(true);
    if (resetTimer.current !== null) window.clearTimeout(resetTimer.current);
    resetTimer.current = window.setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className={`flex flex-wrap items-center gap-2 text-xs text-muted-foreground ${className}`}>
      <span className="min-w-0 break-all">
        {/^[0-9]{8}$/.test(referenceId) ? "Case ID" : "Reference"}:{" "}
        <strong className="min-w-0 break-all text-foreground">{referenceId}</strong>
      </span>
      <button
        type="button"
        aria-label={`Copy ${/^[0-9]{8}$/.test(referenceId) ? "case" : "reference"} ID ${referenceId}`}
        onClick={() => void copy()}
        className="min-h-11 shrink-0 rounded-md px-2 font-semibold text-[var(--green-text)] underline underline-offset-2"
      >
        {copied ? "Copied" : "Copy"}
      </button>
    </div>
  );
}

function ShieldX() {
  return (
    <ShieldXIcon
      aria-hidden="true"
      className="h-5 w-5 shrink-0 text-[var(--red)]"
      strokeWidth={2}
    />
  );
}
function LockIcon() {
  return <Lock aria-hidden="true" className="relative h-4 w-4" strokeWidth={1.9} />;
}
function DiscordIcon() {
  return <MessageCircle aria-hidden="true" className="h-4 w-4" strokeWidth={1.9} />;
}
