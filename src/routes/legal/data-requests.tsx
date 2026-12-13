import { createFileRoute } from "@tanstack/react-router";

import { LegalPage } from "../../lib/legal-markdown";
import { getLegalDoc } from "../../lib/legal-docs";
import { withSiteConfig } from "../../lib/site-config";

export const Route = createFileRoute("/legal/data-requests")({
  component: DataRequestsPage,
  head: () => ({ meta: [{ title: "Axex Data Requests and Deletion" }] }),
});

function DataRequestsPage() {
  return <LegalPage source={withSiteConfig(getLegalDoc("data-requests").source)} />;
}
