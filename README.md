# Axex Guardian Portal

Discord bot verification portal for the Axex security bot.

## Verification flow

```mermaid
flowchart LR
    P[Discord panel] --> V[Portal verification link]
    V --> O[Discord OAuth identity binding]
    O --> A{Eligible auto candidate?}
    A -->|yes| S[Server-side verification submit]
    A -->|no| T[Cloudflare Turnstile]
    T --> S
    S --> D[(Neon verification state)]
    S --> Q[(Callback outbox)]
    Q --> B[Axex bot]
    B --> R[Verified role or quarantine]
    B --> L[Guild verification log]
    Q -. retry / Vercel Cron .-> B
```

## Stack

React, Tailwind CSS, TanStack Start, Neon Postgres, and Drizzle ORM.

## Local development

1. Install dependencies with `npm install`.
2. Copy `.env.example` to `.env` and fill in the values.
3. Start the development server with `npm run dev`.
4. To preview the verification experience without a Discord bot or database token, open `http://localhost:5173/verify?demo=1`.

For local development, apply the Drizzle schema with `npm run db:push` when using a new Neon database. Production schema changes use the ordered SQL migrations in `drizzle/`; apply them with `npm run db:migrate` before deploying the matching application version.

## Production deployment

The app produces a standard Node-compatible build and does not depend on Render-specific runtime behavior.

### Vercel

The GitHub repository is linked to the Vercel project. Vercel can use the default settings:

- **Framework preset:** Vite
- **Build command:** `npm run build`
- **Install command:** `npm install`
- **Production branch:** `main`

Add the portal environment variables below to the Vercel project before using OAuth, verification, or bot APIs. Keep server-only values unprefixed; never expose them as `VITE_*` variables.

### Any Node host

```sh
npm install
npm run build
PORT=3000 HOST=0.0.0.0 node server.mjs
```

The `start` script runs the same production server after building:

```sh
npm start
```

### Docker

```sh
docker build -t axex-guardian-portal .
docker run --env-file .env -p 3000:3000 axex-guardian-portal
```

The container listens on `0.0.0.0:$PORT` and can run on any Docker-compatible host.

## Environment variables

- `DATABASE_URL` — Neon serverless Postgres connection string.
- `SESSION_SECRET` — at least 32 random characters; required in production for signed OAuth/session cookies.
- `DISCORD_CLIENT_ID`
- `DISCORD_CLIENT_SECRET`
- `DISCORD_REDIRECT_URI` — set this to `https://your-domain.example/api/auth/callback` in production.
- `TURNSTILE_SITE_KEY`
- `TURNSTILE_SECRET_KEY`
- `PORTAL_HOSTNAME` — optional hostname-only allowlist for Turnstile; defaults to request host.
- `PROXYCHECK_API_KEY` — recommended for production IP/VPN checks.
- `PROXYCHECK_TIMEOUT_MS` — optional ProxyCheck request timeout, clamped to 1–10 seconds.
- `ALLOW_LOCALHOST_NETWORK_CHECK=false` — local development only; do not enable in production.
- `TRUSTED_PROXY_MODE=vercel` on Vercel, `cloudflare` only when requests are guaranteed to pass through Cloudflare, or `none` when no trusted proxy is configured.
- `RATE_LIMIT_BACKEND=neon` — use `memory` only for local development/tests.
- `CRON_SECRET` — server-only bearer secret used by the Vercel Cron fallback for `/api/bot/outbox`.
- `TOKEN_RETENTION_DAYS=30` — token retention for the scheduled cleanup. Verification state and active locks are not removed.
- `AUDIT_LOG_RETENTION_DAYS=365` — audit-log retention for the scheduled cleanup.
- `OUTBOX_RETENTION_DAYS=30` — retention for delivered callback payloads only; pending/processing callbacks are preserved.
- `BOT_TO_PORTAL_KEY` — key for bot requests to portal APIs.
- `PORTAL_TO_BOT_KEY` — key for portal callbacks to the bot.
- `AXEX_BOT_API_KEY` — deprecated one-release fallback for either direction; rotate to the directional keys.
- `BOT_WEBHOOK_URL` — server-only bot verification-result receiver. Use HTTPS in production; the server warns if this is configured with plain HTTP.
- `INTELLIGENCE_URL` — server-only account intelligence API base URL.
- `INTELLIGENCE_API_KEY` — server-only account intelligence API key.
- `VERIFICATION_POLICY_ENABLED=false` — set to `true` only after migration `0009` and later are applied; enables persisted bot-supplied policy, including `autoVerifyEnabled`.
- `ORBIT_ENABLED=false` — enables AxexOrbit for High verification.
- `ORBIT_API_URL` — server-to-server Orbit origin; required when Orbit is enabled. Legacy `ORBIT_BASE_URL` is accepted as a fallback.
- `ORBIT_PUBLIC_URL` — public browser-facing Orbit origin used by the widget and CSP; defaults to `ORBIT_API_URL`.
- `ORBIT_SITE_SECRET` — server-only Bearer secret matching AxexOrbit's `ORBIT_SITE_SECRET`; required when enabled and never use a `VITE_` prefix.
- `ORBIT_SIGNING_SECRET` — reserved for portal-side signing and never sent to Orbit as API authentication.

After changing the deployment domain, update the Discord OAuth redirect URL in the Discord application as well as `DISCORD_REDIRECT_URI`.

The bot should poll `/api/bot/outbox` every 20–30 seconds using the `x-api-key` header. Vercel Cron is a fallback; Hobby plans support daily cron schedules only, so the bot poll is the reliable delivery path. The portal also attempts delivery immediately after recording a terminal verification result. The authenticated Cron request also runs retention cleanup: tokens default to 30 days, audit logs to 365 days, and verification state (including locks) is retained until a release. Apply the additive SQL migrations in `drizzle/` using the Drizzle migration journal before deploying a schema-dependent application version.

Rotate the bot/portal key by setting `BOT_TO_PORTAL_KEY` and `PORTAL_TO_BOT_KEY` in the portal and the matching directional keys in the bot first. Keep `AXEX_BOT_API_KEY` configured only during the one-release compatibility window, verify the bot poll and callbacks, then remove the legacy variable and rotate the Cron secret separately.

The additive schema migrations can remain applied during an application rollback. Migration `0006` adds independent limiter/cache tables and outbox alert metadata; it may be reversed only after deploying code that no longer reads those additions. Migration `0007` corrects exhausted legacy attempts into locks and is intentionally forward-only; do not clear those locks as part of a code rollback—release users through the authenticated bot flow.

## Verification levels

The bot-to-portal `POST /api/bot/token` request accepts optional `level` (`auto`, `low`, `medium`, `high`, or `critical`), `autoCandidate`, `profileSignals`, and `riskSignals` fields. Existing callers remain compatible and default to `low` with no auto candidate. The portal computes an escalation from the trusted token fields, Discord account age, OAuth profile, observed IP/VPN result, and intelligence recommendation; it persists the current level and includes it in the bot callback.

Auto-verification is disabled unless the token's persisted policy enables `autoVerifyEnabled`. It additionally requires the bot-issued `autoCandidate`, at least one positive profile signal, an account at least one day old, no red flags or prior attempts, a successful OAuth identity match, and a clear server-side IP check. If any auto check is missing or negative, the normal network policy applies; otherwise the user continues to the existing challenge flow. IP-check outages fail closed. The portal recognizes the Discord OAuth profile's Nitro, banner, and avatar-decoration fields; the bot may report avatar decoration, nameplate, collectibles, primary guild, Nitro, banner, and bio signals through the authenticated token API.

This portal currently retains its existing Turnstile flow for low/medium levels. High-level submissions fail closed and are delivered as `passed: false` with `level: "high"` because the Orbit provider and bot-side manual-review workflow are outside this repository. Do not enable high-level production traffic until those bot/provider changes are deployed.

Portal migration order is `0000` through `0011`; apply each SQL file once in numeric order before enabling policy persistence. Migration `0011_verification_levels.sql` adds the persisted initial/current level and bot-trusted candidate/profile/risk signal fields. Discord bot review buttons, review timeout sweeping, Orbit integration, and the bot's profile analyzer require changes in the separate bot repository and are not implemented by this portal repository.

Apply migrations and validate the production environment in staging before rollout. Keep directional API keys synchronized with the bot and preserve durable verification locks during rollback.

## Orbit (High level)

Set `ORBIT_ENABLED=true`, `ORBIT_API_URL`, and `ORBIT_SITE_SECRET` in the Vercel project after deploying AxexOrbit; `ORBIT_PUBLIC_URL` may be set separately if the browser-facing origin differs. Use HTTPS origins in production and set Orbit's `ALLOWED_ORIGINS` to include the exact portal origin `https://axex-guardian-portal.vercel.app` so the widget frame can be embedded. `ORBIT_SITE_SECRET` must match exactly on Vercel and Render. The portal exposes a protected `GET /api/orbit-health` diagnostic using the `CRON_SECRET` Bearer token.

Deploy AxexOrbit and configure its `ORBIT_SIGNING_KEY` and `ORBIT_SITE_SECRET` before enabling the portal integration. The portal creates Orbit sessions only through authenticated server routes and verifies proof tokens through `siteverify`; the browser receives only the constrained widget iframe URL.

- High + Orbit enabled: browser uses the Orbit widget instead of Turnstile.
- High + Orbit disabled or missing: safely falls back to Turnstile and flags the verification case.
- Orbit unreachable with `networkFailMode=closed`: verification remains blocked.
- Orbit unreachable with `networkFailMode=open_flag`: verification may pass with an Orbit outage flag/reason.
- Orbit proof failures count as normal failed attempts and follow configured cooldown/lockout policy.
- Each solved Orbit token is replay-protected and is bound to one verification identity and guild.

## Legal pages

The legal pages are available at the [Axex Legal Documents](https://axex-guardian-portal.vercel.app/legal) hub, including [Portal Terms of Use](https://axex-guardian-portal.vercel.app/legal/portal/terms), [Portal Privacy Policy](https://axex-guardian-portal.vercel.app/legal/portal/privacy), and [Data Requests and Deletion](https://axex-guardian-portal.vercel.app/legal/data-requests).

## License

This repository is proprietary and All Rights Reserved. See [LICENSE](LICENSE).
