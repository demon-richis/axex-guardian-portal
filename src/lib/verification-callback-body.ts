import { z } from "zod";

export const TrapSignalsSchema = z
  .object({
    trapFieldFilled: z.array(z.string().min(1).max(40)).max(4).optional(),
    trapButtonClicked: z.object({ isTrusted: z.boolean() }).strict().optional(),
    webdriver: z.boolean().optional(),
    interactionCount: z.number().int().min(0).max(100).optional(),
    mountToSubmitMs: z.number().int().min(0).max(900_000).optional(),
    fieldFillSpreadMs: z.number().int().min(0).max(900_000).optional(),
  })
  .strict();

export type TrapSignals = z.infer<typeof TrapSignalsSchema>;

export const TrapValuesSchema = z
  .record(z.string().min(1).max(100), z.string().max(200))
  .refine((value) => Object.keys(value).length <= 3);
export type TrapValues = z.infer<typeof TrapValuesSchema>;

export const verificationCallbackBody = z
  .object({
    token: z.string().min(1).max(200),
    challengeId: z.string().regex(/^[a-f0-9]{48}$/),
    turnstileToken: z.string().min(1).max(2048).optional(),
    orbitToken: z.string().min(1).max(2048).optional(),
    orbitFailure: z.literal(true).optional(),
    discordId: z.string().max(40).optional(),
    discordTag: z.string().max(100).optional(),
    discordAvatar: z.string().max(200).nullable().optional(),
    vpnDetected: z.boolean().optional(),
    vpnType: z.string().max(100).nullable().optional(),
    clickMs: z.number().int().nonnegative().optional(),
    failureReason: z.enum(["WRONG_ANSWER", "TIMEOUT", "BOT_DETECTED", "VPN_BLOCKED"]).optional(),
    timeout: z.boolean().optional(),
    honeypotTriggered: z.boolean().optional(),
    honeypot: z.string().max(200).optional(),
    trapSignals: TrapSignalsSchema.optional(),
    trapValues: TrapValuesSchema.optional(),
  })
  .strict()
  .refine(
    (body) =>
      Number(Boolean(body.turnstileToken)) +
        Number(Boolean(body.orbitToken)) +
        Number(Boolean(body.orbitFailure)) ===
      1,
  );
