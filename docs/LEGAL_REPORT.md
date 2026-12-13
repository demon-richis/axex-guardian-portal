# Axex legal publication report

Date: 2026-12-13

This report records publication of the finalized Axex legal documents across the Guardian Portal, Discord bot, Account Intelligence service, and AxexOrbit repositories. The supplied legal wording was not rewritten, shortened, summarized, or improved. The private `OWNER_REVIEW_CHECKLIST.md` and task prompt were not copied into any repository or public page.

## Published documents and routes

The Guardian Portal is the public canonical host. The portal route and repository path are listed first; service mirrors are listed in the final column. Mirror files were compared byte-for-byte with their corresponding portal files after LD5.

| Document | Public route | Guardian Portal path and adding commit | Service mirror path and adding commit |
|---|---|---|---|
| Axex Legal Documents overview | `/legal` | `legal/OVERVIEW.md` — `5a5dd6f1cb0c37a113c55b52b55321ce6a2a49fa` (LD1) | None; portal hub document |
| Axex Data Requests and Deletion | `/legal/data-requests` | `legal/DATA_REQUESTS_AND_DELETION.md` — `5a5dd6f1cb0c37a113c55b52b55321ce6a49fa` (LD1) | None; shared portal document |
| Axex Bot Terms of Service | `/legal/bot/terms` | `legal/bot/TERMS_OF_SERVICE.md` — `5a5dd6f1cb0c37a113c55b52b55321ce6a49fa` (LD1) | `/tmp/repo-scan/axex/legal/TERMS_OF_SERVICE.md` — `b0677c68e97f09c79f52ab36ba7f8819e1828123` (LD2) |
| Axex Bot Privacy Policy | `/legal/bot/privacy` | `legal/bot/PRIVACY_POLICY.md` — `5a5dd6f1cb0c37a113c55b52b55321ce6a49fa` (LD1) | `/tmp/repo-scan/axex/legal/PRIVACY_POLICY.md` — `b0677c68e97f09c79f52ab36ba7f8819e1828123` (LD2) |
| Axex Verification Portal Terms of Use | `/legal/portal/terms` | `legal/portal/TERMS_OF_USE.md` — `5a5dd6f1cb0c37a113c55b52b55321ce6a2a49fa` (LD1) | None; portal-hosted service document |
| Axex Verification Portal Privacy Policy | `/legal/portal/privacy` | `legal/portal/PRIVACY_POLICY.md` — `5a5dd6f1cb0c37a113c55b52b55321ce6a2a49fa` (LD1) | None; portal-hosted service document |
| Axex Account Intelligence Terms of Use | `/legal/intelligence/terms` | `legal/intelligence/TERMS_OF_USE.md` — `5a5dd6f1cb0c37a113c55b52b55321ce6a2a49fa` (LD1) | `/tmp/repo-scan/axex-account-intelligence/legal/TERMS_OF_USE.md` — `8bb32982f1542f315f5e9048466c6d51f197a5be` (LD3) |
| Axex Account Intelligence Privacy Notice | `/legal/intelligence/privacy` | `legal/intelligence/PRIVACY_NOTICE.md` — `5a5dd6f1cb0c37a113c55b52b55321ce6a2a49fa` (LD1) | `/tmp/repo-scan/axex-account-intelligence/legal/PRIVACY_NOTICE.md` — `8bb32982f1542f315f5e9048466c6d51f197a5be` (LD3) |
| AxexOrbit Terms of Use | `/legal/orbit/terms` | `legal/orbit/TERMS_OF_USE.md` — `5a5dd6f1cb0c37a113c55b52b55321ce6a2a49fa` (LD1) | `/tmp/repo-scan/axex-orbit/legal/TERMS_OF_USE.md` — `2412be3eb983bd53c427c03cee38bcb549285905` (LD4) |
| AxexOrbit Privacy Policy | `/legal/orbit/privacy` | `legal/orbit/PRIVACY_POLICY.md` — `5a5dd6f1cb0c37a113c55b52b55321ce6a2a49fa` (LD1) | `/tmp/repo-scan/axex-orbit/legal/PRIVACY_POLICY.md` — `2412be3eb983bd53c427c03cee38bcb549285905` (LD4) |

The legacy portal paths `/terms` and `/privacy` remain only as permanent HTTP 308 redirects to `/legal`; the canonical public routes are the routes in the table above.

## Task commits

| Task | Repository | Commit | Result |
|---|---|---|---|
| LD1 | `axex-guardian-portal` | `5a5dd6f1cb0c37a113c55b52b55321ce6a2a49fa` | Added the separate portal legal documents, hub/routes, registry, redirects, links, tests, and inventory updates. |
| LD2 | `axex` | `b0677c68e97f09c79f52ab36ba7f8819e1828123` | Added bot Terms and Privacy mirrors and updated bot legal pointers. |
| LD2b | `axex` | `8ff25e954cc8520ce443c9672a949356a2c92f67` | Removed unused `GuildMessages` and `MessageContent` gateway intents. |
| LD3 | `axex-account-intelligence` | `8bb32982f1542f315f5e9048466c6d51f197a5be` | Added intelligence Terms and Privacy Notice mirrors and updated pointers. |
| LD4 | `axex-orbit` | `2412be3eb983bd53c427c03cee38bcb549285905` | Added Orbit Terms and Privacy mirrors and updated pointers. The MIT `LICENSE` remained untouched. |
| LD5 | `axex-guardian-portal` | `066e5d950f33b065a628a67291286a714e27842d` | Replaced the remaining portal README legacy links and security contact placeholder. |
| LD6 | `axex-guardian-portal` | To be assigned by the commit containing this report. | Added this final report. |

All task commits were pushed to their respective `main` branches. The repositories were clean and synchronized with `origin/main` after each push.

## Validation results

### Guardian Portal

- `npm run check`: passed; ESLint and TypeScript no-emit check passed after LD5.
- Earlier LD1 validation: `npm test` passed, 132/132 tests; `npm run build` passed.
- HTTP smoke tests passed: all legal routes returned 200, and `/terms` and `/privacy` returned 308 with `Location: /legal`.
- `git diff --check`: passed.

### Discord bot

- `npm ci` completed from the committed lockfile.
- Documentation-stage tests passed: 201/201.
- Post-LD2b tests passed: 202/202.
- `npm run check`: passed after LD2b.
- `git diff --check`: passed.

### Account Intelligence

- `npm ci` completed from the committed lockfile. npm reported two moderate dependency-audit findings during installation; no package manifest or lockfile was changed for this documentation task.
- `npm run check`: passed.
- `npm test`: 24/24 passed.
- `git diff --check`: passed.

### AxexOrbit

- `npm run check`: passed; 41/41 tests passed.
- `npm run testSecurity`: 4/4 passed.
- `npm run testA11y`: 1/1 passed.
- `npm run redteam`: completed; blind random click and scene-reading synthetic attacks were 0.0%, while the documented determined human-like synthetic attacker reached 100.0%.
- `npm run audit`: passed with 0 vulnerabilities.
- `git diff --check`: passed.
- `LICENSE` was verified unchanged.

## Message-content finding

The bot source does not read Discord message content. No `messageCreate` or `messageUpdate` handlers were found, and no source path consumes message text. The only related gateway intents were unused `GuildMessages` and `MessageContent`; both were removed in the separate LD2b commit. The Message Content privileged intent must still be disabled manually in the Discord Developer Portal.

## Retention finding

Account Intelligence code matches the supplied Privacy Notice without a code change. `cleanupExpiredData()` defaults to 180 days for behavior events, 90 days for unflagged IP records, and 365 days for outcomes. `index.js` runs cleanup at startup and schedules it again every 24 hours with an unref'd interval.

## Contact and consistency checks

The required public values are reflected in the portal configuration and published documents/pointers: `axex.support@gmail.com`, `https://discord.gg/Z7egNYmTYv`, operator `Demon`, and country `India`. The six service-document mirror pairs were compared byte-for-byte and all matched their corresponding portal copies. No private checklist or task prompt was copied.

## Wording and link fixes

No finalized legal document body received a typo fix or wording change. Therefore there are no legal-document typo/link fixes to report. The implementation did replace repository pointer placeholders and legacy links outside the finalized legal bodies, including `[PORTAL URL]`, `[CONTACT EMAIL]`, and legacy `/terms` and `/privacy` references. The portal's legacy routes are retained as compatibility redirects only.

## Remaining manual actions and owner decisions

1. In the Discord Developer Portal, set the Terms URL to `https://axex-guardian-portal.vercel.app/legal/bot/terms` and the Privacy URL to `https://axex-guardian-portal.vercel.app/legal/bot/privacy`.
2. In the Discord Developer Portal, disable the Message Content privileged intent.
3. Announce the new legal documents in the support server.

The existing data inventory also marks infrastructure/provider retention and some bot production deletion schedules for owner confirmation; this publication task did not invent or change those operational facts.
