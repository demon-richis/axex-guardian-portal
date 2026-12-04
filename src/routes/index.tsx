import { createFileRoute } from "@tanstack/react-router";
import { motion, useReducedMotion } from "framer-motion";

function AxexBrand() {
  return (
    <a href="/" className="legacy-brand" aria-label="Axex home">
      <span className="legacy-brand-mark">A</span>
      <span>AXEX</span>
    </a>
  );
}

function ShieldIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 3 19 6v5c0 4.2-2.6 7.7-7 10-4.4-2.3-7-5.8-7-10V6l7-3Z" />
      <path d="m9 12 2 2 4-4" />
    </svg>
  );
}

function LockIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <rect x="5" y="10" width="14" height="11" rx="2" />
      <path d="M8 10V7a4 4 0 0 1 8 0v3" />
    </svg>
  );
}

function DiscordIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="legacy-discord-icon">
      <path
        fill="currentColor"
        d="M19.54 5.16A16.4 16.4 0 0 0 15.5 4l-.49 1a14.8 14.8 0 0 0-6.02 0L8.5 4c-1.4.22-2.75.6-4.04 1.16C1.9 9.35 1.2 13.38 1.55 17.35a16.5 16.5 0 0 0 4.97 2.5l1.2-1.64c-.66-.24-1.3-.54-1.9-.9l.46-.35c3.67 1.72 7.9 1.72 11.57 0l.47.35c-.61.36-1.25.66-1.91.9l1.2 1.64a16.5 16.5 0 0 0 4.98-2.5c.4-4.6-.7-8.59-3.05-12.19ZM8.53 15.13c-1.1 0-2-.99-2-2.2s.88-2.2 2-2.2 2 .99 2 2.2-.9 2.2-2 2.2Zm6.94 0c-1.1 0-2-.99-2-2.2s.88-2.2 2-2.2 2 .99 2 2.2-.9 2.2-2 2.2Z"
      />
    </svg>
  );
}

function SupportIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="8" />
      <path d="M12 8v4l2.5 1.5M8 12h.01M16 12h.01" />
    </svg>
  );
}

const steps = [
  "Open the server you joined",
  "Press Verify in the verification channel",
  "Follow the secure link back to this portal",
];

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
  const reduceMotion = useReducedMotion();
  const reveal = reduceMotion
    ? {}
    : {
        initial: { opacity: 0, y: 18 },
        animate: { opacity: 1, y: 0 },
        transition: { duration: 0.55, ease: [0.22, 1, 0.36, 1] },
      };

  return (
    <motion.main className="legacy-portal apple-portal" {...reveal}>
      <div className="legacy-page">
        <motion.header
          className="legacy-header"
          {...(reduceMotion
            ? {}
            : {
                initial: { opacity: 0, y: -10 },
                animate: { opacity: 1, y: 0 },
                transition: { duration: 0.45, delay: 0.08 },
              })}
        >
          <div className="legacy-header-inner">
            <AxexBrand />
            <span className="legacy-header-status">
              <span className="legacy-status-dot" aria-hidden="true" />
              Private verification
            </span>
          </div>
        </motion.header>

        <motion.section
          className="legacy-card apple-card"
          aria-labelledby="portal-title"
          {...(reduceMotion
            ? {}
            : {
                initial: { opacity: 0, y: 22, scale: 0.985 },
                animate: { opacity: 1, y: 0, scale: 1 },
                transition: { duration: 0.65, delay: 0.16, ease: [0.22, 1, 0.36, 1] },
              })}
        >
          <div className="legacy-card-accent" />
          <div className="legacy-card-content">
            <p className="legacy-eyebrow">
              <span aria-hidden="true">◆</span> Secure access
            </p>
            <div className="legacy-shield" aria-hidden="true">
              <ShieldIcon />
            </div>
            <h1 id="portal-title">Verify from Discord</h1>
            <p className="legacy-intro">
              This is the verification portal for servers protected by Axex. You need your personal
              verification link to continue.
            </p>

            <div className="legacy-section-label">How to verify</div>
            <motion.ol
              className="legacy-steps"
              initial={reduceMotion ? false : "hidden"}
              animate={reduceMotion ? undefined : "visible"}
              variants={{
                hidden: {},
                visible: { transition: { staggerChildren: 0.07, delayChildren: 0.28 } },
              }}
            >
              {steps.map((step, index) => (
                <motion.li
                  key={step}
                  variants={{
                    hidden: { opacity: 0, x: -8 },
                    visible: { opacity: 1, x: 0, transition: { duration: 0.3 } },
                  }}
                >
                  <span className="legacy-step-number">{index + 1}</span>
                  <span className="legacy-step-copy">{step}</span>
                </motion.li>
              ))}
            </motion.ol>

            <div className="legacy-notice">
              <LockIcon />
              <span>Verification links are personal. Do not share yours with anyone.</span>
            </div>

            <div className="legacy-actions">
              <a className="legacy-button legacy-button-primary" href="https://discord.com/app">
                <DiscordIcon />
                <span>Open Discord</span>
                <span className="legacy-button-arrow" aria-hidden="true">
                  ↗
                </span>
              </a>
              <a className="legacy-button legacy-button-secondary" href="/support">
                <SupportIcon />
                <span>Need help?</span>
              </a>
            </div>
            <p className="legacy-action-hint">
              Verification is completed in Discord. This page only guides you back safely.
            </p>

            <nav className="legacy-legal" aria-label="Legal">
              <a href="/terms">Terms</a>
              <a href="/privacy">Privacy</a>
              <a href="/support">Support</a>
            </nav>
          </div>
        </motion.section>

        <footer className="legacy-footer">
          <p>Secured by Axex&nbsp; • &nbsp;Your IP is checked privately</p>
          <p>
            Running a server?{" "}
            <a href="https://discord.com/oauth2/authorize?client_id=1453399273550123050&scope=bot%20applications.commands&permissions=8">
              Add Axex
            </a>{" "}
            • Not affiliated with Discord Inc.
          </p>
        </footer>
      </div>
    </motion.main>
  );
}
