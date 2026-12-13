import { createFileRoute } from "@tanstack/react-router";

import { LegalPage } from "../../../lib/legal-markdown";
import { getLegalDoc } from "../../../lib/legal-docs";
import { withSiteConfig } from "../../../lib/site-config";

export const Route = createFileRoute("/legal/intelligence/privacy")({
  component: IntelligencePrivacyPage,
  head: () => ({ meta: [{ title: "Axex Account Intelligence Privacy Notice" }] }),
});

function IntelligencePrivacyPage() {
  return <LegalPage source={withSiteConfig(getLegalDoc("intelligence-privacy").source)} />;
}
