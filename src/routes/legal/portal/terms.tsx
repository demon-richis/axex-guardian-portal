import { createFileRoute } from "@tanstack/react-router";

import { LegalPage } from "../../../lib/legal-markdown";
import { getLegalDoc } from "../../../lib/legal-docs";
import { withSiteConfig } from "../../../lib/site-config";

export const Route = createFileRoute("/legal/portal/terms")({
  component: PortalTermsPage,
  head: () => ({ meta: [{ title: "Axex Verification Portal Terms of Use" }] }),
});

function PortalTermsPage() {
  return <LegalPage source={withSiteConfig(getLegalDoc("portal-terms").source)} />;
}
