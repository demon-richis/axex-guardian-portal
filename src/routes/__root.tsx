import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  HeadContent,
  Scripts,
} from "@tanstack/react-router";
import { type ReactNode } from "react";

import appCss from "../styles.css?url";
import { SiteFooter } from "../lib/site-footer";
import { siteConfig } from "../lib/site-config";

function NotFoundComponent() {
  return (
    <div className="relative flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <img
          src="/brand/axex-logo.jpeg"
          alt="Axex logo"
          width={72}
          height={72}
          className="mx-auto mb-6 rounded-xl"
        />
        <h1 className="text-7xl font-bold text-foreground">404</h1>
        <h2 className="mt-4 text-xl font-semibold text-foreground">Page not found</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          The page you're looking for doesn't exist or has been moved.
        </p>
        <div className="mt-6">
          <Link
            to="/"
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Go home
          </Link>
        </div>
      </div>
      <SiteFooter className="absolute bottom-6 left-0 right-0 text-center text-xs text-muted-foreground" />
    </div>
  );
}

function describePageError(error: unknown): string {
  if (error && typeof error === "object") {
    const detail = error as { status?: unknown; statusCode?: unknown; name?: unknown };
    const status = detail.status ?? detail.statusCode;
    if (status === 401 || status === 403)
      return "This request was rejected because Axex could not confirm the required access or verification session. Reopen the original verification link and try again.";
    if (status === 404)
      return "The requested page or resource was not found. Check the link or return to the verification page.";
    if (status === 408 || status === 504 || detail.name === "TimeoutError")
      return "A required request timed out before the page could finish loading. Check your connection and retry.";
    if (status === 429)
      return "Axex received too many requests. Wait a moment before trying again.";
    if (status === 503)
      return "A required Axex service is temporarily unavailable. No verification result was submitted; try again shortly.";
    if (typeof status === "number" && status >= 500)
      return "The server failed while preparing this page. Its technical details were recorded securely; try again shortly.";
  }
  return "An unexpected application error stopped this page. Axex could not safely identify a more specific cause. Try again once, then contact server staff if it continues.";
}

function ErrorComponent({ error, reset }: { error: unknown; reset: () => void }) {
  console.error(error);
  const router = useRouter();
  const description = describePageError(error);

  return (
    <div className="relative flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <img
          src="/brand/axex-logo.jpeg"
          alt="Axex logo"
          width={72}
          height={72}
          className="mx-auto mb-6 rounded-xl"
        />
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          This page didn't load
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">{description}</p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            onClick={() => {
              router.invalidate();
              reset();
            }}
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Try again
          </button>
          <a
            href="/"
            className="inline-flex items-center justify-center rounded-md border border-input bg-background px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-accent"
          >
            Go home
          </a>
        </div>
      </div>
      <SiteFooter className="absolute bottom-6 left-0 right-0 text-center text-xs text-muted-foreground" />
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "Axex Verification" },
      { name: "description", content: "Axex secure Discord verification." },
      { name: "contact", content: siteConfig.supportEmail },
      { property: "og:type", content: "website" },
      { property: "og:image", content: "/brand/social/axex-og-1200x630.jpeg" },
      { name: "twitter:image", content: "/brand/social/axex-og-1200x630.jpeg" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [
      {
        rel: "stylesheet",
        href: appCss,
      },
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap",
      },
      { rel: "icon", href: "/favicon.ico", type: "image/x-icon" },
      { rel: "icon", href: "/brand/icons/favicon-16x16.png", sizes: "16x16", type: "image/png" },
      { rel: "icon", href: "/brand/icons/favicon-32x32.png", sizes: "32x32", type: "image/png" },
      { rel: "apple-touch-icon", href: "/brand/icons/apple-touch-icon.png", sizes: "180x180" },
      { rel: "manifest", href: "/site.webmanifest" },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();

  return (
    <QueryClientProvider client={queryClient}>
      {/* Required: nested routes render here. Removing <Outlet /> breaks all child routes. */}
      <Outlet />
    </QueryClientProvider>
  );
}
