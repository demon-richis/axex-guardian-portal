import { createFileRoute } from "@tanstack/react-router";

import { LegalPage } from "../../../lib/legal-markdown";
import { getLegalDoc } from "../../../lib/legal-docs";
import { withSiteConfig } from "../../../lib/site-config";

export const Route = createFileRoute("/legal/orbit/terms")({
  component: OrbitTermsPage,
  head: () => ({ meta: [{ title: "AxexOrbit Terms of Use" }] }),
});

function OrbitTermsPage() {
  return <LegalPage source={withSiteConfig(getLegalDoc("orbit-terms").source)} />;
}
