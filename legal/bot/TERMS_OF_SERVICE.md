# Axex Bot Terms of Service

Effective date: 2026-12-12
Last updated: 2026-12-12
Version: 2.0

## Summary

Axex is a Discord security bot. A server owner or administrator adds it to a server to verify new members, quarantine suspicious accounts, detect raids, and check other bots. These terms explain what Axex does, what server owners are responsible for, how automated decisions work, and the limits of the service. By adding, configuring, or using the Axex Bot you agree to these terms.

These terms cover the Axex Bot only. The verification portal, the account-intelligence service, and the AxexOrbit captcha each have their own terms. The full list is in the Axex Legal Documents overview.

## 1. Who we are

Axex is operated by Demon, from India ("we", "us", "Axex"). You can reach us at axex.support@gmail.com or in the [Support Discord server](https://discord.gg/Z7egNYmTYv).

## 2. What the Axex Bot does

Depending on how a server configures it, the Axex Bot can:

- Set up verification roles and channels (for example Verified, Unverified, and Quarantined roles and the verify, quarantine, and axex-logs channels) when an authorized person runs the setup command.
- Detect new members and decide how each one should be verified, using signals such as account age, profile signals, network checks, and join patterns.
- Send a member a verification request that is completed on the Axex verification portal.
- Apply the result: give the Verified role, or quarantine the member for review instead of removing them, as the server has configured.
- Detect join waves (raids) and apply server-configured protections, including event mode for a limited number of hours.
- Check bots that join the server against a list of known verified and blocked bots, and apply the action the server chose (alert, restrict, kick, or ban).
- Write case records and log embeds so moderators can see what happened and why.
- Let designated Axex administrators manage these features through bot commands.

Features can change over time. We may add, change, or remove commands and settings.

## 3. Eligibility and acceptance

You may use Axex only if you may lawfully use Discord and meet Discord's own terms and minimum age. If you add Axex to a server, you confirm that you have the authority to do so for that server. If you use Axex on behalf of a community or organization, you confirm that you may accept these terms for it.

Discord's own Terms of Service, Community Guidelines, and decisions continue to apply. Do not use Axex to evade Discord enforcement.

## 4. Server owner and administrator responsibilities

The server owner and anyone the owner trusts with Axex are responsible for how Axex is used in that server. In particular, you are responsible for:

- Choosing the settings, verification rules, actions, and thresholds that suit your community, and checking that they are lawful and appropriate for your members.
- Deciding who can manage Axex. Only give access to people you trust.
- Giving your members clear notice that Axex is used in your server, that members may be asked to verify on an external page, and that verification results and case logs are visible to your moderators.
- Keeping the roles, channel permissions, and bot permissions needed for Axex to work. If the bot's role is below the roles it must manage, or lacks permissions, features will fail.
- Controlling who can read the axex-logs channel and any other channel where Axex posts case information. These logs can contain personal information about members.
- Reviewing quarantined members fairly and correcting mistakes. Axex gives you tools and signals; the moderation decision about a member is yours.
- Making sure your use of Axex follows the laws that apply to you and your community.

## 5. Axex administrators and the Zero Trust model

Axex uses a Zero Trust admin model. A person who manages Axex does not need broad Discord permissions to use Axex controls; instead, Axex administrators are added by Discord user ID and their actions are performed through bot commands. The server owner is always treated as an authorized administrator for that server.

Because of this model:

- Anyone the owner adds as an Axex administrator can change Axex settings for that server within the commands available to them.
- Axex administrators are added by user ID, not by role.
- Actions taken through Axex are recorded in the server's audit and log records.

Protect the account of every administrator. If an administrator account is compromised, remove that administrator immediately.

## 6. Your server's configuration

Settings are stored per server. They can include verification thresholds, new-account handling, honeypot behavior, VPN and proxy checks, raid detection thresholds, the time a member has to verify and when reminders are sent, event mode, bot-verification actions, and the list of bots your server has approved.

We may set sensible defaults, and we may change defaults when the service changes. You are responsible for reviewing the settings that apply to your server.

## 7. Automated decisions, quarantine, and honeypots

Verification results, risk levels, quarantine, cooldowns, lockouts, challenge selection, honeypot actions, raid detection, and event mode are automated security measures. They are based on signals and thresholds and they can be wrong. In particular:

- A real person can be flagged by mistake, for example because of a new account, a shared network, a VPN, or unusual behavior. A malicious account can also pass.
- Axex is designed to quarantine rather than immediately remove a member where the configured flow allows it, so that a moderator can review the case. Which action is taken (warn, flag, quarantine, kick, or ban) depends on your server's settings. Some settings, such as a honeypot or a blocked-bot action, can remove or ban an account.
- A member who does not finish verification within the configured time may be reminded and then quarantined or marked as expired, depending on your settings.
- Attempt limits, cooldowns, and lockouts are configurable by the server.

You must not rely on Axex as the only basis for a serious decision about a person. Review important cases yourself. Members who think a decision is wrong should contact the server's moderators first, using the case ID shown to them.

## 8. Bot verification

When a bot joins a server where bot verification is enabled, Axex checks the bot's ID against a list maintained by Axex of verified and blocked bots, then against Discord's own verified-bot status, and treats it as verified, blocked, or unverified. Your server can approve specific bots and choose the action for unverified and blocked bots.

The list is maintained by us and can be wrong or out of date. A bot being marked verified is not a guarantee that it is safe. You are responsible for deciding which bots you allow in your server.

## 9. Acceptable use

You must not:

- Use Axex to harass, discriminate against, stalk, or unlawfully target people, or to collect information that your server does not need.
- Attack, overload, scrape, or interfere with Axex or any Axex service, or try to access data or systems you are not authorized to access.
- Bypass, test, or reverse engineer verification, quarantine, or security controls for the purpose of attacking them or helping others get around them.
- Submit another person's identity or help someone evade a verification or a ban.
- Use Axex in a way that breaks Discord's terms, Discord's developer policies, or the law.
- Resell, sublicense, or run a competing service using Axex without our written permission.

If you find a security problem, please report it privately using the contact details in section 19 instead of publishing it.

## 10. Data and privacy

How Axex handles personal information is described in the Axex Bot Privacy Policy, and in the privacy documents for the verification portal, account-intelligence service, and AxexOrbit. Those documents form part of how you may use Axex. Verification data can include personal information about your members, so you must give your members notice and handle case logs responsibly.

## 11. Third-party services

Axex depends on Discord and on other providers described in the privacy documents, such as hosting, database, and security-check providers. Their availability, limits, and terms are outside our control. If a provider changes, fails, or restricts access, parts of Axex may stop working.

## 12. Availability, changes, suspension, and removal

Axex is provided on an as-available basis. We may change, pause, or remove features, and we may update how the service works. We may limit, suspend, or end access to Axex for a server or a person if we believe the service is being abused, if there is a security risk, if Discord or a provider requires it, or for operational reasons.

A server owner can remove Axex from the server at any time by removing the bot. Removing the bot does not by itself delete the records Axex already holds for that server. To ask for those records to be deleted, follow the process in the Axex Data Requests and Deletion document.

## 13. Intellectual property and license

The Axex Bot code, name, logo, and materials belong to us and are protected by their applicable license. The Axex Bot repository is proprietary and All Rights Reserved unless we give written permission otherwise. These terms do not give you any right to copy, host, modify, redistribute, or run your own version of the Axex Bot. You may use the bot as a service in your Discord server as described here.

## 14. No guarantee

Axex does not guarantee that it will detect every bot, alt account, raid, proxy, attack, or other abuse. It does not guarantee that a decision is correct, that Discord will apply a role change or action, that messages and logs will be delivered, or that the service will be available without interruption or errors.

## 15. Disclaimer and limitation of liability

Axex is provided "as is" and "as available". To the fullest extent allowed by law, we do not promise that the service will be error-free, secure against every threat, or fit for a particular purpose.

To the extent allowed by law, we are not responsible for indirect, special, incidental, or consequential loss, or for loss of access, members, data, reputation, or revenue, arising from use of Axex, moderation decisions, mistaken automated results, provider outages, or actions taken by Discord. Because Axex is provided free of charge unless we tell you otherwise in writing, our total responsibility to you for any claim relating to Axex is limited to the extent the law allows. Nothing in these terms removes rights that cannot legally be removed.

## 16. Your responsibility to us

You are responsible for claims that arise from your own misuse of Axex, from settings you chose, or from your failure to give your members the notices these terms require. To the extent allowed by law, you will not hold us responsible for loss caused by those things.

## 17. Governing law and disputes

These terms are governed by the laws of India, except where mandatory law requires otherwise. If you have a complaint or a dispute, please contact us first at axex.support@gmail.com so we can try to resolve it in good faith. If it cannot be resolved, the courts of competent jurisdiction in India will handle it.

## 18. Changes to these terms

We may update these terms when the service, the law, or our practices change. The current version always shows its effective date and version. If a change is significant, we will make a reasonable effort to announce it, for example in the Support Discord server. If you keep using Axex after a change takes effect, you accept the updated terms. If you do not accept them, remove Axex from your server.

## 19. Contact

Questions about these terms: axex.support@gmail.com

Support: [Support Discord server](https://discord.gg/Z7egNYmTYv)

Operator: Demon, India

## Changelog

- 2026-12-12 (v2.0): Separate, detailed Axex Bot terms. Replaces the combined 2026-11-26 Terms of Service.
