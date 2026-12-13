import { createFileRoute } from "@tanstack/react-router";

import { LegalPage } from "../../../lib/legal-markdown";
import { getLegalDoc } from "../../../lib/legal-docs";
import { withSiteConfig } from "../../../lib/site-config";

export const Route = createFileRoute("/legal/bot/terms")({
  component: BotTermsPage,
  head: () => ({ meta: [{ title: "Axex Bot Terms of Service" }] }),
});

function BotTermsPage() {
  return <LegalPage source={withSiteConfig(getLegalDoc("bot-terms").source)} />;
}
