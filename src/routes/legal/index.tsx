import { createFileRoute } from "@tanstack/react-router";

import { LegalPage } from "../../lib/legal-markdown";
import { getLegalDoc } from "../../lib/legal-docs";
import { withSiteConfig } from "../../lib/site-config";

export const Route = createFileRoute("/legal/")({
  component: LegalOverviewPage,
  head: () => ({ meta: [{ title: "Axex Legal Documents" }] }),
});

function LegalOverviewPage() {
  return <LegalPage source={withSiteConfig(getLegalDoc("overview").source)} />;
}
