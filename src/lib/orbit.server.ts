type OrbitResponse = {
  session?: unknown;
  success?: unknown;
};

const ORBIT_REQUEST_TIMEOUT_MS = 60_000;
const ORBIT_RETRY_DELAY_MS = 250;

function parseOrbitOrigin(configuredUrl: string, variableName: string): string {
  const url = new URL(configuredUrl);
  if (
    url.username ||
    url.password ||
    url.pathname !== "/" ||
    url.search ||
    url.hash ||
    (process.env["NODE_ENV"] === "production" && url.protocol !== "https:")
  ) {
    throw new Error(`${variableName} must be an origin-only HTTPS URL in production`);
  }
  return url.origin;
}

function orbitConfig(): { apiOrigin: string; publicOrigin: string; secret: string } {
  const apiUrl =
    process.env["ORBIT_API_URL"]?.trim() ||
    process.env["ORBIT_BASE_URL"]?.trim() ||
    process.env["ORBIT_PUBLIC_URL"]?.trim();
  const secret =
    process.env["ORBIT_SIGNING_SECRET"]?.trim() || process.env["ORBIT_SITE_SECRET"]?.trim();
  if (!apiUrl || !secret) throw new Error("Orbit is not configured");
  const apiUrlName = process.env["ORBIT_API_URL"]?.trim()
    ? "ORBIT_API_URL"
    : process.env["ORBIT_BASE_URL"]?.trim()
      ? "ORBIT_BASE_URL"
      : "ORBIT_PUBLIC_URL";
  const configuredPublicUrl =
    process.env["ORBIT_PUBLIC_URL"]?.trim() || process.env["ORBIT_BASE_URL"]?.trim() || apiUrl;
  return {
    apiOrigin: parseOrbitOrigin(apiUrl, apiUrlName),
    publicOrigin: parseOrbitOrigin(configuredPublicUrl, "ORBIT_PUBLIC_URL"),
    secret,
  };
}

export function orbitEnabled(): boolean {
  return process.env["ORBIT_ENABLED"]?.trim().toLowerCase() === "true";
}

async function postOrbit(path: string, body: Record<string, string>): Promise<OrbitResponse> {
  const { apiOrigin, secret } = orbitConfig();
  let response: Response | undefined;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      response = await fetch(`${apiOrigin}${path}`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${secret}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(ORBIT_REQUEST_TIMEOUT_MS),
      });
    } catch (error) {
      if (attempt === 1) {
        const cause =
          error != null && typeof error === "object" && "cause" in error ? error.cause : undefined;
        const causeCode =
          cause != null && typeof cause === "object" && "code" in cause
            ? `, cause code ${String(cause.code)}`
            : "";
        const detail = error instanceof Error ? `${error.name}: ${error.message}` : String(error);
        throw new Error(`Orbit ${path} request failed: ${detail}${causeCode}`);
      }
      await new Promise((resolve) => setTimeout(resolve, ORBIT_RETRY_DELAY_MS * 2 ** attempt));
      continue;
    }

    if (response.ok || response.status < 500 || attempt === 1) break;
    await new Promise((resolve) => setTimeout(resolve, ORBIT_RETRY_DELAY_MS * 2 ** attempt));
  }
  if (!response) throw new Error(`Orbit ${path} request failed without a response`);
  if (!response.ok) {
    const errorResult = (await response
      .clone()
      .json()
      .catch(() => null)) as { reason?: unknown } | null;
    const reason =
      typeof errorResult?.reason === "string" && /^[a-z0-9_]{1,64}$/.test(errorResult.reason)
        ? ` (${errorResult.reason})`
        : "";
    throw new Error(`Orbit ${path} request failed with HTTP ${response.status}${reason}`);
  }
  const result = (await response.json().catch(() => null)) as OrbitResponse | null;
  if (!result) throw new Error("Orbit returned an invalid response");
  return result;
}

export function orbitPublicOrigin(): string {
  return orbitConfig().publicOrigin;
}

export async function createOrbitSession(userId: string, guildId: string): Promise<string> {
  const result = await postOrbit("/v1/session", { userId, guildId, difficulty: "high" });
  if (typeof result.session !== "string" || !result.session) {
    throw new Error("Orbit did not return a session");
  }
  return result.session;
}

export async function verifyOrbitProof(
  token: string,
  userId: string,
  guildId: string,
): Promise<boolean> {
  const result = await postOrbit("/v1/siteverify", { token, userId, guildId });
  return result.success === true;
}
