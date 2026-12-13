import { createFileRoute } from "@tanstack/react-router";

import { LegalPage } from "../../../lib/legal-markdown";
import { getLegalDoc } from "../../../lib/legal-docs";
import { withSiteConfig } from "../../../lib/site-config";

export const Route = createFileRoute("/legal/orbit/privacy")({
  component: OrbitPrivacyPage,
  head: () => ({ meta: [{ title: "AxexOrbit Privacy Policy" }] }),
});

function OrbitPrivacyPage() {
  return <LegalPage source={withSiteConfig(getLegalDoc("orbit-privacy").source)} />;
}
