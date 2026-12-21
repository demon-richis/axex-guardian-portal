import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { validateApiKey } from "../../lib/api-auth.server.ts";
import { getDb } from "../../lib/db/client.server.ts";
import { auditLogs, verificationState } from "../../lib/db/schema.ts";
import { releaseVerificationState } from "../../lib/verification-state.server.ts";

const Body = z.object({
  guildId: z.string().min(1).max(40),
  userId: z.string().min(1).max(40),
});

type BotHoneypotReleaseDependencies = {
  validateApiKey: typeof validateApiKey;
  getDb: typeof getDb;
  verificationState: typeof verificationState;
  auditLogs: typeof auditLogs;
};

export async function handleBotHoneypotReleaseRequest(
  request: Request,
  dependencies: BotHoneypotReleaseDependencies = {
    validateApiKey,
    getDb,
    verificationState,
    auditLogs,
  },
) {
  const authError = dependencies.validateApiKey(request);
  if (authError) return authError;

  const parsed = Body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Invalid request" }, { status: 400 });

  try {
    const db = dependencies.getDb();
    await releaseVerificationState(db, parsed.data.guildId, parsed.data.userId);
    await db.insert(dependencies.auditLogs).values({
      guildId: parsed.data.guildId,
      userId: parsed.data.userId,
      eventType: "HONEYPOT_STATE_RELEASED",
      severity: "info",
      flagged: false,
      metadata: { source: "bot_honeypot_release" },
    });
    return Response.json({
      success: true,
      guildId: parsed.data.guildId,
      userId: parsed.data.userId,
    });
  } catch (error) {
    console.error(
      "[bot/honeypot-release] Request failed:",
      error instanceof Error ? error.name : "unknown",
    );
    return Response.json({ error: "Internal server error" }, { status: 500 });
  }
}

export const Route = createFileRoute("/api/bot/honeypot-release")({
  server: {
    handlers: {
      POST: ({ request }) => handleBotHoneypotReleaseRequest(request),
    },
  },
});
