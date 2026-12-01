import { createFileRoute } from "@tanstack/react-router";

function AxexMark() {
  return (
    <svg viewBox="0 0 40 40" aria-hidden="true" className="h-9 w-9 text-[var(--green)]">
      <path d="M4 31 20 4l16 27h-7L20 15 11 31H4Z" fill="currentColor" />
      <path d="m14 31 6-10 6 10h-5l-1-2-1 2h-5Z" fill="currentColor" opacity=".55" />
    </svg>
  );
}

export const Route = createFileRoute("/")({
  component: GuardianPortalHome,
  head: () => ({
    meta: [
      { title: "Axex Guardian Portal" },
      {
        name: "description",
        content:
          "The Axex Guardian Portal provides secure verification for Discord community members.",
      },
      { property: "og:title", content: "Axex Guardian Portal" },
      {
        property: "og:description",
        content: "Secure verification for Discord communities protected by Axex.",
      },
      { property: "og:type", content: "website" },
    ],
  }),
});

function GuardianPortalHome() {
  return (
    <main className="flex min-h-screen flex-col bg-background">
      <header className="border-b border-[var(--border)]">
        <div className="mx-auto flex w-full max-w-5xl items-center justify-between px-6 py-5">
          <a href="/" className="flex items-center gap-3 text-sm font-bold tracking-[0.2em]">
            <AxexMark />
            <span>AXEX</span>
          </a>
          <span className="rounded-full border border-[var(--border)] bg-[var(--red-soft)] px-3 py-1 text-[0.65rem] font-semibold uppercase tracking-[0.18em] text-[var(--red-text)]">
            Guardian Portal
          </span>
        </div>
      </header>

      <section className="flex flex-1 items-center px-6 py-20">
        <div className="mx-auto w-full max-w-2xl">
          <p className="mb-5 text-xs font-semibold uppercase tracking-[0.24em] text-[var(--green-text)]">
            Secure community verification
          </p>
          <h1 className="max-w-xl text-4xl font-bold tracking-tight text-foreground sm:text-6xl">
            Guardian Portal
          </h1>
          <p className="mt-6 max-w-xl text-base leading-8 text-muted-foreground sm:text-lg">
            The Axex Guardian Portal helps Discord communities verify members before they enter. It
            works with Axex security checks to reduce abuse, protect your community, and keep
            verification simple for real users.
          </p>
          <div className="mt-9 flex items-center gap-4 text-sm">
            <span className="inline-flex items-center gap-2 rounded-md border border-[var(--border)] bg-[var(--green-soft)] px-4 py-2.5 font-semibold text-[var(--green-text)]">
              <span className="h-2 w-2 rounded-full bg-[var(--green)]" aria-hidden="true" />
              Axex protection active
            </span>
          </div>
        </div>
      </section>

      <footer className="border-t border-[var(--border)]">
        <div className="mx-auto flex w-full max-w-5xl flex-col gap-3 px-6 py-6 text-sm text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
          <span>© {new Date().getFullYear()} Axex</span>
          <nav aria-label="Legal" className="flex gap-5">
            <a className="hover:text-foreground" href="/privacy">
              Privacy
            </a>
            <a className="hover:text-foreground" href="/terms">
              Terms
            </a>
          </nav>
        </div>
      </footer>
    </main>
  );
}
