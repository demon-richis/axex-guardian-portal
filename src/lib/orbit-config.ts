export type OrbitEnvironment = Record<string, string | undefined>;

export class OrbitIntegrationError extends Error {
  readonly code: string;
  readonly statusCode: number | undefined;

  constructor(code: string, statusCode?: number) {
    super(code);
    this.name = "OrbitIntegrationError";
    this.code = code;
    this.statusCode = statusCode;
  }
}

function value(env: OrbitEnvironment, name: string): string | undefined {
  return env[name]?.trim() || undefined;
}

function normalizeOrigin(
  raw: string | undefined,
  variableName: string,
  env: OrbitEnvironment,
): string {
  if (!raw) throw new OrbitIntegrationError(`env_missing:${variableName}`);
  const normalized = raw.trim().replace(/\/+$/, "");
  let url: URL;
  try {
    url = new URL(normalized);
  } catch {
    throw new OrbitIntegrationError(`env_invalid:${variableName}`);
  }
  const isLocalhost =
    url.hostname === "localhost" ||
    url.hostname.endsWith(".localhost") ||
    url.hostname === "127.0.0.1" ||
    url.hostname === "[::1]";
  if (
    url.username ||
    url.password ||
    url.pathname !== "/" ||
    url.search ||
    url.hash ||
    !["http:", "https:"].includes(url.protocol) ||
    (env["NODE_ENV"] === "production" && (url.protocol !== "https:" || isLocalhost))
  ) {
    throw new OrbitIntegrationError(`env_invalid:${variableName}`);
  }
  return url.origin;
}

function configuredApiUrl(env: OrbitEnvironment): { value: string; name: string } {
  const apiUrl = value(env, "ORBIT_API_URL");
  if (apiUrl) return { value: apiUrl, name: "ORBIT_API_URL" };
  const legacyUrl = value(env, "ORBIT_BASE_URL");
  if (legacyUrl) return { value: legacyUrl, name: "ORBIT_BASE_URL" };
  const publicUrl = value(env, "ORBIT_PUBLIC_URL");
  if (publicUrl) return { value: publicUrl, name: "ORBIT_PUBLIC_URL" };
  throw new OrbitIntegrationError("env_missing:ORBIT_API_URL");
}

export function resolveOrbitOrigins(env: OrbitEnvironment): {
  apiOrigin: string;
  publicOrigin: string;
} {
  const apiUrl = configuredApiUrl(env);
  const apiOrigin = normalizeOrigin(apiUrl.value, apiUrl.name, env);
  const publicUrl = value(env, "ORBIT_PUBLIC_URL");
  const publicOrigin = publicUrl ? normalizeOrigin(publicUrl, "ORBIT_PUBLIC_URL", env) : apiOrigin;
  return { apiOrigin, publicOrigin };
}

export function parseOrbitEnabled(raw: string | undefined): boolean {
  if (!raw?.trim()) return false;
  switch (raw.trim().toLowerCase()) {
    case "true":
    case "1":
    case "yes":
      return true;
    case "false":
    case "0":
    case "no":
      return false;
    default:
      throw new OrbitIntegrationError("env_invalid:ORBIT_ENABLED");
  }
}

export function validateOrbitConfiguration(env: OrbitEnvironment = process.env): {
  enabled: boolean;
  valid: boolean;
  code?: string | undefined;
  issues: string[];
} {
  let enabled: boolean;
  try {
    enabled = parseOrbitEnabled(env["ORBIT_ENABLED"]);
  } catch (error) {
    const code =
      error instanceof OrbitIntegrationError ? error.code : "env_invalid:ORBIT_CONFIGURATION";
    return { enabled: false, valid: false, code, issues: [code] };
  }
  if (!enabled) return { enabled: false, valid: true, issues: [] };

  const issues: string[] = [];
  try {
    resolveOrbitOrigins(env);
  } catch (error) {
    issues.push(
      error instanceof OrbitIntegrationError ? error.code : "env_invalid:ORBIT_CONFIGURATION",
    );
  }
  const secret = value(env, "ORBIT_SITE_SECRET");
  if (!secret) {
    issues.push("env_missing:ORBIT_SITE_SECRET");
  } else if (new TextEncoder().encode(secret).byteLength < 32) {
    issues.push("env_invalid:ORBIT_SITE_SECRET");
  }
  if (issues.length) {
    return {
      enabled: false,
      valid: false,
      code: issues[0]!,
      issues,
    };
  }
  return { enabled: true, valid: true, issues: [] };
}

export function orbitConfigurationPresence(env: OrbitEnvironment = process.env) {
  return {
    enabled: Boolean(value(env, "ORBIT_ENABLED")),
    apiUrl: Boolean(value(env, "ORBIT_API_URL")),
    publicUrl: Boolean(value(env, "ORBIT_PUBLIC_URL")),
    legacyBaseUrl: Boolean(value(env, "ORBIT_BASE_URL")),
    siteSecret: Boolean(value(env, "ORBIT_SITE_SECRET")),
    signingSecret: Boolean(value(env, "ORBIT_SIGNING_SECRET")),
  };
}
