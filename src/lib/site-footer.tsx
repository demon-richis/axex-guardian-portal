import type { ReactNode } from "react";

import { siteConfig } from "./site-config";

export function SiteFooter({
  className = "",
  children,
}: {
  className?: string;
  children?: ReactNode;
}) {
  return (
    <footer className={className}>
      {children}
      <p>
        Owner: {siteConfig.ownerName} · {siteConfig.country}
      </p>
      <p>
        <a href={`mailto:${siteConfig.supportEmail}`}>{siteConfig.supportEmail}</a>
        {" · "}
        <a href={siteConfig.supportDiscord} target="_blank" rel="noopener noreferrer">
          Support Discord
        </a>
      </p>
    </footer>
  );
}
