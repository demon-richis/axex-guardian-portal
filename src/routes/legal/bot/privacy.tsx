import { createFileRoute } from "@tanstack/react-router";

import { LegalPage } from "../../../lib/legal-markdown";
import { getLegalDoc } from "../../../lib/legal-docs";
import { withSiteConfig } from "../../../lib/site-config";

export const Route = createFileRoute("/legal/bot/privacy")({
  component: BotPrivacyPage,
  head: () => ({ meta: [{ title: "Axex Bot Privacy Policy" }] }),
});

function BotPrivacyPage() {
  return <LegalPage source={withSiteConfig(getLegalDoc("bot-privacy").source)} />;
}
