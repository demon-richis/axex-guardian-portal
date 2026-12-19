import { createFileRoute } from "@tanstack/react-router";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { CASE_CODE_PATTERN, isCaseCodeCollision } from "../../lib/case-code.server.ts";
import { isReferenceIdCollision } from "../../lib/reference-id.server.ts";
import type { auditLogs, verificationState, verifyTokens } from "../../lib/db/schema.ts";
import type { getDb } from "../../lib/db/client.server.ts";
import {
  normalizeVerificationPolicy,
  parseOptionalVerificationPolicy,
  policyForVerificationLevel,
} from "../../lib/verification-policy.server.ts";
import { isVerificationPolicyEnabled } from "../../lib/verification-policy-schema.server.ts";
import {
  ProfileSignalsSchema,
  RiskSignalsSchema,
  VerificationLevelSchema,
} from "../../lib/verification-level.server.ts";
import { issueTokenAndState } from "../../lib/token-issuance.server.ts";

type BotTokenDependencies = {
  validateApiKey: (request: Request) => Response | null;
  getDb: typeof getDb;
  auditLogs: typeof auditLogs;
  verifyTokens: typeof verifyTokens;
  verificationState: typeof verificationState;
  policyPersistenceEnabled?: boolean;
};

const Body = z.object({
  token: z.string().min(1).max(200),
  userId: z.string().min(1).max(40),
  guildId: z.string().min(1).max(40),
  guildName: z.string().max(200).optional(),
  guildMemberCount: z.number().int().nonnegative().optional(),
  expiresAt: z.string().datetime({ offset: true }),
  caseCode: z.string().regex(CASE_CODE_PATTERN).optional(),
  policy: z.record(z.string(), z.unknown()).optional(),
  level: VerificationLevelSchema.optional(),
  autoCandidate: z.boolean().optional(),
  profileSignals: ProfileSignalsSchema.optional(),
  riskSignals: RiskSignalsSchema.optional(),
});

function safeFailureDetails(stage: string, error: unknown) {
  let current: unknown = error;
  let sqlState: string | undefined;
  for (let depth = 0; depth < 3 && current && typeof current === "object"; depth += 1) {
    const candidate = current as { code?: unknown; cause?: unknown };
    if (typeof candidate.code === "string" && /^[0-9A-Z]{5}$/.test(candidate.code)) {
      sqlState = candidate.code;
      break;
    }
    current = candidate.cause;
  }
  return {
    stage,
    errorName: error instanceof Error ? error.name : "unknown",
    ...(sqlState ? { sqlState } : {}),
  };
}

function failedResponse(stage: string, error: unknown) {
  console.error("[bot/token] Request failed:", safeFailureDetails(stage, error));
  return Response.json({ error: "Internal server error" }, { status: 500 });
}

export async function handleBotTokenRequest(request: Request, dependencies: BotTokenDependencies) {
  console.log("[bot/token] Request received");
  let stage = "authentication";
  try {
    const authError = dependencies.validateApiKey(request);
    if (authError) return authError;

    stage = "body_validation";
    const parsed = Body.safeParse(await request.json().catch(() => null));
    if (!parsed.success) {
      console.error("[bot/token] Invalid request body");
      return Response.json({ error: "Missing or invalid required fields" }, { status: 400 });
    }

    const {
      token,
      userId,
      guildId,
      guildName,
      guildMemberCount,
      expiresAt,
      caseCode,
      level = "low",
      autoCandidate = false,
      profileSignals = {},
      riskSignals = {},
    } = parsed.data;
    let policy;
    try {
      policy = parseOptionalVerificationPolicy(parsed.data.policy);
    } catch {
      console.error("[bot/token] Invalid verification policy");
      return Response.json({ error: "Invalid verification policy" }, { status: 400 });
    }
    stage = "database_initialization";
    const db = dependencies.getDb();
    const persistPolicy = dependencies.policyPersistenceEnabled ?? isVerificationPolicyEnabled();
    const storedPolicy = persistPolicy ? (policy ?? undefined) : undefined;
    const now = new Date();
    stage = "verification_state_lookup";
    const state = (
      await db
        .select()
        .from(dependencies.verificationState)
        .where(
          and(
            eq(dependencies.verificationState.userId, userId),
            eq(dependencies.verificationState.guildId, guildId),
          ),
        )
        .limit(1)
    )[0];
    const effectivePolicy = policyForVerificationLevel(policy ?? state?.policy, level);
    if (state?.lockedAt || (state?.attempts ?? 0) >= effectivePolicy.maxAttempts) {
      return Response.json(
        { error: "Verification is locked", locked: true, attempts: state?.attempts ?? 0 },
        { status: 423 },
      );
    }
    if (state?.cooldownUntil && state.cooldownUntil.getTime() > now.getTime()) {
      return Response.json(
        {
          error: "Verification is on cooldown",
          cooldownUntil: state.cooldownUntil.toISOString(),
          attempts: state.attempts,
        },
        { status: 429 },
      );
    }
    for (let attempt = 0; attempt < 10; attempt += 1) {
      const crypto = await import("node:crypto");
      const referenceId = `AX-${crypto.randomBytes(16).toString("hex").toUpperCase()}`;
      try {
        stage = "token_and_state_atomic_write";
        const issued = await issueTokenAndState(db, {
          token,
          userId,
          guildId,
          guildName: guildName || "Unknown",
          guildMemberCount: guildMemberCount || 0,
          expiresAt: new Date(expiresAt),
          referenceId,
          caseCode: caseCode ?? null,
          level,
          autoCandidate,
          profileSignals,
          riskSignals,
          policy: storedPolicy,
          now,
        });
        if ("tokenConflict" in issued) {
          return Response.json(
            { error: "Token conflicts with an existing verification" },
            { status: 409 },
          );
        }
        if (!issued.created) {
          console.log("[bot/token] Saved successfully");
          return Response.json({
            success: true,
            reused: true,
            token: issued.token,
            referenceId: issued.referenceId,
            caseCode: issued.caseCode,
            expiresAt: issued.expiresAt.toISOString(),
          });
        }
        console.log("[bot/token] Saved successfully");
        return Response.json({
          success: true,
          token: issued.token,
          referenceId: issued.referenceId,
          caseCode: issued.caseCode,
        });
      } catch (error) {
        if (isCaseCodeCollision(error)) {
          return Response.json({ error: "case_code_conflict" }, { status: 409 });
        }
        if (isReferenceIdCollision(error)) continue;
        return failedResponse(stage, error);
      }
    }
    console.error("[bot/token] Could not allocate a unique verification reference");
    return Response.json({ error: "Could not allocate verification reference" }, { status: 503 });
  } catch (error) {
    return failedResponse(stage, error);
  }
}

export const Route = createFileRoute("/api/bot/token")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        try {
          const [{ validateApiKey }, { verifyTokens, verificationState, auditLogs }, { getDb }] =
            await Promise.all([
              import("@/lib/api-auth.server"),
              import("@/lib/db/schema"),
              import("@/lib/db/client.server"),
            ]);
          return handleBotTokenRequest(request, {
            validateApiKey,
            auditLogs,
            verifyTokens,
            verificationState,
            getDb,
          });
        } catch (error) {
          return failedResponse("dependency_loading", error);
        }
      },
    },
  },
});
