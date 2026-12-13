import { createFileRoute } from "@tanstack/react-router";

import { LegalPage } from "../../../lib/legal-markdown";
import { getLegalDoc } from "../../../lib/legal-docs";
import { withSiteConfig } from "../../../lib/site-config";

export const Route = createFileRoute("/legal/intelligence/terms")({
  component: IntelligenceTermsPage,
  head: () => ({ meta: [{ title: "Axex Account Intelligence Terms of Use" }] }),
});

function IntelligenceTermsPage() {
  return <LegalPage source={withSiteConfig(getLegalDoc("intelligence-terms").source)} />;
}
