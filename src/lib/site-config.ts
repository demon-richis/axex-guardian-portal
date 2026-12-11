export const siteConfig = {
  supportEmail: "axex.support@gmail.com",
  supportDiscord: "https://discord.gg/Z7egNYmTYv",
  country: "India",
  ownerName: "Demon",
} as const;

export function withSiteConfig(source: string): string {
  return source
    .replaceAll(
      "[CONTACT EMAIL]",
      `[${siteConfig.supportEmail}](mailto:${siteConfig.supportEmail})`,
    )
    .replaceAll("[SUPPORT SERVER URL]", `[Support Discord server](${siteConfig.supportDiscord})`)
    .replaceAll("[OWNER NAME]", siteConfig.ownerName)
    .replaceAll("[GOVERNING LAW / COUNTRY]", siteConfig.country);
}
