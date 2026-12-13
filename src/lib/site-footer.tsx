import { Link } from "@tanstack/react-router";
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
      <nav aria-label="Legal" className="flex flex-wrap justify-center gap-x-3 gap-y-1">
        <Link to="/legal">Legal</Link>
        <Link to="/legal/portal/terms">Terms</Link>
        <Link to="/legal/portal/privacy">Privacy</Link>
        <Link to="/legal/data-requests">Data requests</Link>
      </nav>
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
