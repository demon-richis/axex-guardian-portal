import { createFileRoute } from "@tanstack/react-router";

import { LegalPage } from "../../../lib/legal-markdown";
import { getLegalDoc } from "../../../lib/legal-docs";
import { withSiteConfig } from "../../../lib/site-config";

export const Route = createFileRoute("/legal/portal/privacy")({
  component: PortalPrivacyPage,
  head: () => ({ meta: [{ title: "Axex Verification Portal Privacy Policy" }] }),
});

function PortalPrivacyPage() {
  return <LegalPage source={withSiteConfig(getLegalDoc("portal-privacy").source)} />;
}
