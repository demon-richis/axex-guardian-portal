# Axex Verification Portal Privacy Policy

Effective date: 2026-12-12
Last updated: 2026-12-12
Version: 2.0

## Summary

The Axex verification portal is the website where you complete a verification request from a Discord server that uses Axex. To do that, it signs you in with Discord (identity only), may check your network connection, runs a challenge, and sends the result back to the Axex Bot. This policy explains what the portal collects, why, who receives it, how long it is kept, and what choices you have. We do not sell personal information, and we do not use it for advertising.

This policy covers the portal website only. The Axex Bot, the account-intelligence service, and AxexOrbit have their own privacy documents, listed in the Axex Legal Documents overview.

## 1. Who we are and our role

The portal is operated by Demon, from India ("we", "us", "Axex"). Contact: axex.support@gmail.com. A server owner decides to use Axex and sends you a verification request; we run the portal that handles it.

## 2. What the portal collects and processes

| Category | Examples | Why |
| --- | --- | --- |
| Discord identity | Discord user ID, username, display name, and avatar, obtained when you sign in with Discord using the "identify" permission | Confirm that the signed-in account is the one the verification was issued for, and show who is verifying |
| Verification request details | A unique token, the server ID, the case and reference IDs, the verification level, the request status, attempt counts, cooldown and lock state, the challenge result, and timestamps | Run and protect the verification flow and prevent replay |
| Server details | Server ID, name, icon, member count, and the server's verification settings | Apply the right rules for the server |
| Network information | Your IP address (when our hosting setup provides it), and results such as VPN, proxy, hosting, Tor, datacenter, or shared-network classification, country, network (ASN), and provider | Network checks, risk assessment, same-network correlation, and abuse prevention |
| Challenge information | The result of the Cloudflare Turnstile check, or a signed result from AxexOrbit | Decide whether the challenge was passed |
| Page events | Steps of the flow (for example page opened, sign-in started, sign-in completed, network check result, challenge passed or failed, result sent), a device type of mobile, desktop, or unknown, and a short detail note | Troubleshooting, security review, and showing moderators what happened |
| Response timing and honeypot signals | How quickly a control was used, and whether a hidden honeypot control was triggered, where the server has this enabled | Detect automation |
| Risk and profile signals | Account age, profile signals, risk level, and risk reasons received from the Axex Bot and the account-intelligence service | Choose the right verification level |
| Rules acknowledgment | A record that you acknowledged the server's rules, where required | Complete verification |
| Audit and security records | Entries recording submissions, callbacks, and suspicious attempts, which can include your user ID, tag, IP address, and a reason | Security review, same-network correlation, and troubleshooting |

The portal does not ask for your Discord password. The "identify" permission does not let Axex read your messages, see your servers, or act as you. We have not found any storage of your Discord access or refresh token in the portal's records. The portal does not use advertising or analytics trackers.

## 3. Cookies and similar technology

The portal uses two cookies, which are needed for sign-in to work securely:

| Cookie | Purpose | Lifetime |
| --- | --- | --- |
| axex_oauth_state | Protects the Discord sign-in from forgery and ties it to your request | 10 minutes |
| axex_session | Keeps you signed in during the verification, tied to your Discord ID and your request | 15 minutes |

Both are HttpOnly, Secure, and SameSite=Lax. We do not use cookies for advertising or tracking across sites. If you block these cookies, you will not be able to sign in and verify.

## 4. How we use the information

We use it to:

- Confirm that the person verifying is the intended Discord account.
- Check your connection for VPN, proxy, or similar networks, where the server enables this.
- Run the challenge and decide the result, including attempt limits, cooldowns, and lockouts.
- Send the result to the Axex Bot so it can give you access or place you in quarantine.
- Give moderators the information they need to review a case.
- Protect the portal and servers from automation, replay, same-network abuse, and other attacks.
- Troubleshoot errors and keep the service running.
- Answer your requests and meet legal requirements.

## 5. Who receives the information

- Discord, for sign-in and for account information.
- Cloudflare, which runs the Turnstile challenge. The portal sends it the challenge response and, when available, your IP address for the check.
- ProxyCheck (proxycheck.io), which receives your IP address so it can classify the network.
- Hosting and infrastructure providers, including Vercel (website hosting), Neon (PostgreSQL database), and the host of the AxexOrbit service. They process data only to provide those services to us.
- The Axex Bot and the server's moderators, who receive the verification result, case ID, and related signals. Case information is posted in the server's own channels, and the server controls who can read it.
- The Axex account-intelligence service, which receives user, server, and network signals and step events so it can analyze risk. See its privacy notice.
- AxexOrbit, when your request requires the high-risk challenge.
- Google Fonts. The portal loads its font from Google, so Google can receive your IP address and browser details when the page loads.
- Discord's image servers, which supply your avatar and server icons when they are displayed.
- Authorities, where we are required by law or to protect rights, safety, or security.

We do not sell personal information and we do not give it to third parties for their own marketing.

## 6. How long we keep information

| Record | How long |
| --- | --- |
| Verification tokens and their details | Cleaned up after 30 days by default once eligible. Tokens with a result still being delivered are kept until delivery finishes. |
| Audit logs and suspicious-attempt records | 365 days by default |
| Delivered result-delivery (outbox) records | 30 days by default |
| Rate-limit counters and network-check cache | Short-lived; they expire automatically |
| Cookies | 10 and 15 minutes, as described above |
| Verification state (attempts, cooldowns, locks, results) | Kept for as long as it is needed for the request, the server's moderation, and security. It is deleted when a valid deletion request applies. |

These values are the defaults in our configuration and may be changed. Same-network correlation looks at activity in the same server within a 72-hour window. Records held by other services are covered by their own policies, and records posted to a server's Discord channels are controlled by that server and Discord.

## 7. Security

We use signed and time-limited tokens and cookies, replay protection, server-side challenge checks, same-origin checks, rate limits, secret-key authentication between Axex services, and request size and time limits. Error pages show generic messages so that internal details are not exposed. No system is completely secure, and we cannot promise that every attack will be prevented.

## 8. Automated decisions

The portal makes automated security decisions, such as which challenge you get, whether a network looks risky, and whether an attempt passed. These can be wrong. You can ask the server's moderators to review your case using your case ID, and you can contact us. A moderator, not the portal alone, decides what happens to your access where the server's flow supports review.

## 9. Your choices and rights

- You can stop at any time by closing the page or cancelling the Discord authorization. If you cancel, no verification result is submitted for that attempt.
- You can ask for access to, correction of, or deletion of information about you, or ask about an automated decision, by following the Axex Data Requests and Deletion process or writing to axex.support@gmail.com. Please include the server name, the case or reference ID, and your Discord user ID if you are comfortable sharing it.
- Some records may need to be kept for security, fraud prevention, legal reasons, or an active verification. We will tell you when that applies.

## 10. Children

The portal is not directed at children. You must meet Discord's minimum age to use Discord. If you believe a child's information was handled inappropriately, contact us and we will look into it.

## 11. International processing

The portal and its providers may process information in countries other than the one where you live, because Discord, Cloudflare, ProxyCheck, Google, and our hosting and database providers operate internationally. By using the portal you understand that your information can be processed outside your country.

## 12. Changes

We may update this policy when the portal, our providers, or the law change. The current version always shows its effective date and version. For significant changes we will make a reasonable effort to announce them, for example in the Support Discord server.

## 13. Contact

Privacy questions and requests: axex.support@gmail.com

Support: [Support Discord server](https://discord.gg/Z7egNYmTYv)

Operator: Demon, India

## Changelog

- 2026-12-12 (v2.0): Separate, detailed portal privacy policy. Replaces the combined 2026-11-26 Privacy Policy. Adds the cookie table, page events, and the Google Fonts disclosure.
