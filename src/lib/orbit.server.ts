import { timingSafeEqual } from "node:crypto";
import {
  OrbitIntegrationError,
  orbitConfigurationPresence,
  parseOrbitEnabled,
  resolveOrbitOrigins,
  validateOrbitConfiguration,
  type OrbitEnvironment,
} from "./orbit-config.ts";

export {
  OrbitIntegrationError,
  orbitConfigurationPresence,
  parseOrbitEnabled,
  validateOrbitConfiguration,
};

type OrbitResponse = {
  session?: unknown;
  success?: unknown;
  reason?: unknown;
};

const ORBIT_REQUEST_TIMEOUT_MS = 60_000;
const ORBIT_HEALTH_TIMEOUT_MS = 65_000;
const ORBIT_RETRY_DELAY_MS = 250;

export function orbitEnabled(): boolean {
  return parseOrbitEnabled(process.env["ORBIT_ENABLED"]);
}

function siteSecret(env: OrbitEnvironment): string {
  const secret = env["ORBIT_SITE_SECRET"]?.trim();
  if (!secret) throw new OrbitIntegrationError("env_missing:ORBIT_SITE_SECRET");
  if (Buffer.byteLength(secret, "utf8") < 32) {
    throw new OrbitIntegrationError("env_invalid:ORBIT_SITE_SECRET");
  }
  return secret;
}

function orbitConfig(env: OrbitEnvironment = process.env): {
  apiOrigin: string;
  publicOrigin: string;
  siteSecret: string;
} {
  const { apiOrigin, publicOrigin } = resolveOrbitOrigins(env);
  return { apiOrigin, publicOrigin, siteSecret: siteSecret(env) };
}

export function orbitPublicOrigin(): string {
  return resolveOrbitOrigins(process.env).publicOrigin;
}

export function assertOrbitConfiguration(): void {
  orbitConfig();
}

export function isAuthorizedOrbitHealthRequest(
  request: Request,
  expectedToken: string | undefined,
): boolean {
  if (!expectedToken) return false;
  const authorization = request.headers.get("authorization");
  if (!authorization?.startsWith("Bearer ")) return false;
  const supplied = Buffer.from(authorization.slice(7), "utf8");
  const expected = Buffer.from(expectedToken, "utf8");
  return supplied.length === expected.length && timingSafeEqual(supplied, expected);
}

function errorCode(error: unknown): string {
  if (error instanceof OrbitIntegrationError) return error.code;
  const names: string[] = [];
  let current = error;
  for (let depth = 0; depth < 4 && current && typeof current === "object"; depth += 1) {
    const record = current as { name?: unknown; cause?: unknown; code?: unknown };
    if (
      record.name === "AbortError" ||
      record.name === "TimeoutError" ||
      record.code === "ETIMEDOUT"
    ) {
      return "orbit_timeout";
    }
    if (["ENOTFOUND", "EAI_AGAIN", "EAI_FAIL"].includes(String(record.code))) {
      return "orbit_dns";
    }
    names.push(typeof record.name === "string" ? record.name : "");
    current = record.cause;
  }
  return names.includes("TypeError") ? "orbit_network" : "orbit_request_failed";
}

export function orbitFailureCode(error: unknown): string {
  return errorCode(error);
}

export function logOrbitFailure(
  event: string,
  caseId: string | null | undefined,
  error: unknown,
): void {
  console.error("[orbit] request_failed", {
    event,
    caseId: caseId || "unknown",
    code: errorCode(error),
    ...(error instanceof OrbitIntegrationError && error.statusCode
      ? { statusCode: error.statusCode }
      : {}),
  });
}

async function retryDelay(attempt: number): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, ORBIT_RETRY_DELAY_MS * 2 ** attempt));
}

async function postOrbit(path: string, body: Record<string, string>): Promise<OrbitResponse> {
  const { apiOrigin, siteSecret } = orbitConfig();
  let response: Response | undefined;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      response = await fetch(`${apiOrigin}${path}`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${siteSecret}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(ORBIT_REQUEST_TIMEOUT_MS),
      });
    } catch (error) {
      if (attempt === 1) {
        throw new OrbitIntegrationError(errorCode(error));
      }
      await retryDelay(attempt);
      continue;
    }
    if (response.ok || response.status < 500 || attempt === 1) break;
    await retryDelay(attempt);
  }
  if (!response) throw new OrbitIntegrationError("orbit_no_response");
  if (!response.ok) {
    throw new OrbitIntegrationError(`orbit_http_${response.status}`, response.status);
  }
  let result: OrbitResponse;
  try {
    result = (await response.json()) as OrbitResponse;
  } catch {
    throw new OrbitIntegrationError("orbit_bad_json");
  }
  if (result === null || typeof result !== "object" || Array.isArray(result)) {
    throw new OrbitIntegrationError("orbit_bad_json");
  }
  return result;
}

export async function createOrbitSession(userId: string, guildId: string): Promise<string> {
  const result = await postOrbit("/v1/session", { userId, guildId, difficulty: "high" });
  if (typeof result.session !== "string" || !result.session) {
    throw new OrbitIntegrationError("orbit_bad_response");
  }
  return result.session;
}

export async function verifyOrbitProof(
  token: string,
  userId: string,
  guildId: string,
): Promise<boolean> {
  const result = await postOrbit("/v1/siteverify", { token, userId, guildId });
  if (typeof result.success !== "boolean") {
    throw new OrbitIntegrationError("orbit_bad_response");
  }
  return result.success;
}

export async function orbitHealthSnapshot(
  fetcher: typeof fetch = fetch,
  env: OrbitEnvironment = process.env,
): Promise<{
  enabled: boolean;
  configurationValid: boolean;
  variables: ReturnType<typeof orbitConfigurationPresence>;
  reachable: boolean;
  status: number | null;
  latencyMs: number | null;
}> {
  const variables = orbitConfigurationPresence(env);
  const validation = validateOrbitConfiguration(env);
  let enabled = false;
  try {
    enabled = parseOrbitEnabled(env["ORBIT_ENABLED"]);
  } catch {
    // The configuration validity flag reports an invalid feature-flag value.
  }
  let apiOrigin: string;
  try {
    apiOrigin = resolveOrbitOrigins(env).apiOrigin;
  } catch {
    return {
      enabled,
      configurationValid: validation.valid,
      variables,
      reachable: false,
      status: null,
      latencyMs: null,
    };
  }
  const startedAt = Date.now();
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const response = await fetcher(`${apiOrigin}/health/live`, {
        method: "GET",
        cache: "no-store",
        signal: AbortSignal.timeout(ORBIT_HEALTH_TIMEOUT_MS),
      });
      if (response.ok || response.status < 500 || attempt === 1) {
        return {
          enabled,
          configurationValid: validation.valid,
          variables,
          reachable: response.ok,
          status: response.status,
          latencyMs: Date.now() - startedAt,
        };
      }
    } catch {
      if (attempt === 1) {
        return {
          enabled,
          configurationValid: validation.valid,
          variables,
          reachable: false,
          status: null,
          latencyMs: Date.now() - startedAt,
        };
      }
    }
    await retryDelay(attempt);
  }
  return {
    enabled,
    configurationValid: validation.valid,
    variables,
    reachable: false,
    status: null,
    latencyMs: Date.now() - startedAt,
  };
}
