# Axex Bot Privacy Policy

Effective date: 2026-12-12
Last updated: 2026-12-12
Version: 2.0

## Summary

The Axex Bot is a Discord security bot. It processes limited Discord account information, server settings, and verification results so that a server can verify new members, quarantine suspicious accounts, detect raids, and check other bots. It does not read the content of your messages, it does not ask for your Discord password, and we do not sell personal information or use it for advertising.

This policy covers the Axex Bot only. The verification portal, the account-intelligence service, and AxexOrbit each have their own privacy documents, listed in the Axex Legal Documents overview.

## 1. Who we are and our role

Axex is operated by Demon, from India ("we", "us", "Axex"). Contact: axex.support@gmail.com.

A server owner or administrator decides to add Axex to a server and chooses its settings. In practice, the server decides whether and how Axex is used for its members, and we run the service that carries out those choices. We also use some information for our own security and abuse prevention. Server owners are responsible for telling their members that Axex is used in their server.

## 2. What the Axex Bot processes

The table below lists what the bot processes and why.

| Category | Examples | Why |
| --- | --- | --- |
| Discord account information | User ID, username, display name, avatar hash, account creation date, whether the account is a bot, and simple profile signals such as whether the account has an avatar decoration, a banner, a bio, or Nitro (only whether it exists, not its content) | Decide how a member should be verified and assess risk |
| Join and membership information | Time of joining, current roles, role changes made by Axex | Apply Unverified, Verified, and Quarantined roles, and detect join waves |
| Server information | Server ID, name, owner ID, the IDs of the roles and channels Axex uses, and the server's Axex settings | Keep verification tied to the right server and apply its settings |
| Axex administrator information | Discord user IDs of people the server added as Axex administrators, and who added them | Enforce who is allowed to manage Axex (Zero Trust model) |
| Verification and quarantine records | Case ID (eight digits), reference ID, verification result, risk level, attempt state, quarantine or review status, timestamps, moderator actions and notes, reminder and timeout state | Give members and moderators a case reference, support review, and avoid duplicate actions |
| Log and audit records | Embeds posted to the server's log channel, verification events, delivery receipts for results sent by the portal, retry records for role changes | Let moderators see what happened, and make delivery reliable |
| Bot verification records | Bot IDs, bot names, verified or blocked status, servers' approved-bot lists, actions taken when a bot joined | Check bots that join a server |
| Operational data | Technical errors and service status | Keep the bot running and secure |

Things the bot does not do:

- Axex does not read, store, or analyze the content of messages in your server or the content of direct messages sent to it.
- Axex does not receive your IP address from Discord. An IP address is only seen by the verification portal when you open a verification page; see the portal's privacy policy.
- Axex does not ask for your Discord password.

## 3. Where the information comes from

- From Discord, through the Discord API and server events such as a member joining.
- From the server owner and Axex administrators, through setup and settings commands.
- From the other Axex services. The verification portal sends the verification result and related signals back to the bot. The account-intelligence service sends risk analysis results to the bot.
- From us, for the list of verified and blocked bots.

## 4. How we use the information

We use it to:

- Decide how a new member should be verified and send them a verification request, including reminders.
- Apply the result, for example giving the Verified role or placing the member in quarantine.
- Detect coordinated joins and apply the server's raid protections.
- Check bots that join a server.
- Show moderators case information and logs.
- Keep the service secure, prevent abuse, fix errors, and improve how accurate the checks are.
- Respond to your requests and to valid legal requirements.

We do not use personal information for advertising, and we do not sell it.

## 5. Who receives the information

- Discord, because the bot works through Discord.
- Server moderators and administrators. Logs and case information are posted in the server's own channels, and the server controls who can read them. The server owner is responsible for restricting access to those channels.
- The other Axex services (the verification portal, the account-intelligence service, and AxexOrbit) when a verification flow needs them, as described in their own policies.
- Our service providers that host and run Axex, including our database and hosting providers. They process data only to provide those services to us.
- Authorities, where we are required by law or to protect rights, safety, or security.

We do not give personal information to third parties for their own marketing.

## 6. How long we keep information

- Server settings and administrator lists are kept while Axex is in the server.
- Case, quarantine, verification event, and receipt records are kept while they are needed to support moderation, security, and audit of that server. Cases that were started but never given a reference are removed. Expired cases are marked as expired.
- The dropdown menus on log embeds stop working after 24 hours; the underlying case record remains and can be opened with the verification log command.
- Role-retry records exist only to retry a role change that failed, and are not needed once the change succeeds or is given up.
- The bot list is kept for as long as the bot-verification feature exists.
- Servers' approved-bot lists are kept until the server removes an entry.

Some records do not have an automatic deletion date. For those, we keep them only while they are useful for the purposes above, and we delete them when a valid deletion request applies (see section 9). If Axex is removed from a server, the server owner can ask us to delete that server's records, and we will aim to do so within 30 days of a verified request.

Records that other people hold, such as embeds posted in your server's Discord channels or data stored by Discord itself, are controlled by the server and by Discord, not by us.

## 7. Security

We use measures such as secret-key authentication between Axex services, signed and time-limited tokens, replay protection, rate limits, input checks, role-based Axex administration, and limits on who can write to the bot list. We try to keep logs free of unnecessary personal information. No system is completely secure, and we cannot promise that every attack will be prevented.

## 8. Automated decisions

Axex makes automated security decisions, such as which verification level applies, whether to quarantine an account, and whether a bot is verified or blocked. These decisions can be wrong. They are based on signals about the account and the server's settings, and moderators can review quarantined members where the server's flow supports review. If you think a decision about you is wrong, contact the server's moderators with your case ID. You can also contact us.

## 9. Your choices and rights

You can ask us for access to the information Axex holds about you, ask us to correct it, ask us to delete it, or ask about an automated decision. To do this, follow the Axex Data Requests and Deletion process or write to axex.support@gmail.com. Some records are controlled by the server rather than by us, and some may need to be kept for security, fraud prevention, legal reasons, or an active verification. We will tell you when that applies.

If you do not want Axex to process your information, you can leave the server or ask its owner to stop using Axex.

## 10. Children

Axex is not directed at children. You must meet Discord's minimum age to use Discord. If you believe a child's information has been handled in a way that is not appropriate, contact us and we will look into it. Server owners with younger members are responsible for deciding whether Axex is appropriate for their community.

## 11. International processing

Discord and our providers may process information in countries other than the one where you live. By using Axex you understand that information can be processed outside your country.

## 12. Changes

We may update this policy when the bot, our providers, or the law change. The current version always shows its effective date and version. For significant changes we will make a reasonable effort to announce them, for example in the Support Discord server. Server owners may also need to inform their members when their use of Axex changes.

## 13. Contact

Privacy questions and requests: axex.support@gmail.com

Support: [Support Discord server](https://discord.gg/Z7egNYmTYv)

Operator: Demon, India

## Changelog

- 2026-12-12 (v2.0): Separate, detailed Axex Bot privacy policy. Replaces the combined 2026-11-26 Privacy Policy.
