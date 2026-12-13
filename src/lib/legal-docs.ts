import overviewSource from "../../legal/OVERVIEW.md?raw";
import dataRequestsSource from "../../legal/DATA_REQUESTS_AND_DELETION.md?raw";
import botTermsSource from "../../legal/bot/TERMS_OF_SERVICE.md?raw";
import botPrivacySource from "../../legal/bot/PRIVACY_POLICY.md?raw";
import portalTermsSource from "../../legal/portal/TERMS_OF_USE.md?raw";
import portalPrivacySource from "../../legal/portal/PRIVACY_POLICY.md?raw";
import intelligenceTermsSource from "../../legal/intelligence/TERMS_OF_USE.md?raw";
import intelligencePrivacySource from "../../legal/intelligence/PRIVACY_NOTICE.md?raw";
import orbitTermsSource from "../../legal/orbit/TERMS_OF_USE.md?raw";
import orbitPrivacySource from "../../legal/orbit/PRIVACY_POLICY.md?raw";

export const legalDocs = [
  { key: "overview", title: "Axex Legal Documents", route: "/legal", source: overviewSource },
  {
    key: "bot-terms",
    title: "Axex Bot Terms of Service",
    route: "/legal/bot/terms",
    source: botTermsSource,
  },
  {
    key: "bot-privacy",
    title: "Axex Bot Privacy Policy",
    route: "/legal/bot/privacy",
    source: botPrivacySource,
  },
  {
    key: "portal-terms",
    title: "Axex Verification Portal Terms of Use",
    route: "/legal/portal/terms",
    source: portalTermsSource,
  },
  {
    key: "portal-privacy",
    title: "Axex Verification Portal Privacy Policy",
    route: "/legal/portal/privacy",
    source: portalPrivacySource,
  },
  {
    key: "intelligence-terms",
    title: "Axex Account Intelligence Terms of Use",
    route: "/legal/intelligence/terms",
    source: intelligenceTermsSource,
  },
  {
    key: "intelligence-privacy",
    title: "Axex Account Intelligence Privacy Notice",
    route: "/legal/intelligence/privacy",
    source: intelligencePrivacySource,
  },
  {
    key: "orbit-terms",
    title: "AxexOrbit Terms of Use",
    route: "/legal/orbit/terms",
    source: orbitTermsSource,
  },
  {
    key: "orbit-privacy",
    title: "AxexOrbit Privacy Policy",
    route: "/legal/orbit/privacy",
    source: orbitPrivacySource,
  },
  {
    key: "data-requests",
    title: "Axex Data Requests and Deletion",
    route: "/legal/data-requests",
    source: dataRequestsSource,
  },
] as const;

export type LegalDoc = (typeof legalDocs)[number];
export type LegalRoute = LegalDoc["route"];

export function getLegalDoc(key: LegalDoc["key"]): LegalDoc {
  const document = legalDocs.find((item) => item.key === key);
  if (!document) throw new Error(`Unknown legal document: ${key}`);
  return document;
}
