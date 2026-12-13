import { createFileRoute } from "@tanstack/react-router";
import { motion, useReducedMotion } from "framer-motion";
import { ExternalLink, LifeBuoy, Lock, MessageCircle, ShieldCheck } from "lucide-react";

import { SiteFooter } from "../lib/site-footer";

function AxexBrand() {
  return (
    <a href="/" className="legacy-brand" aria-label="Axex home">
      <img
        src="/brand/axex-logo.jpeg"
        alt="Axex logo"
        width={32}
        height={32}
        className="legacy-brand-logo"
      />
      <span>AXEX</span>
    </a>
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
    ? { initial: false, animate: false }
    : {
        initial: { opacity: 0, y: 18 },
        animate: { opacity: 1, y: 0 },
        transition: { duration: 0.55, ease: [0.22, 1, 0.36, 1] as const },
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
              <ShieldCheck size={30} strokeWidth={1.8} />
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
              animate={reduceMotion ? false : "visible"}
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
              <Lock size={17} strokeWidth={1.8} />
              <span>Verification links are personal. Do not share yours with anyone.</span>
            </div>

            <div className="legacy-actions">
              <a
                className="legacy-button legacy-button-primary"
                href="https://discord.com/app"
                target="_blank"
                rel="noopener noreferrer"
              >
                <MessageCircle size={18} strokeWidth={1.8} />
                <span>Open Discord</span>
                <span className="legacy-button-arrow" aria-hidden="true">
                  <ExternalLink size={17} strokeWidth={1.8} />
                </span>
              </a>
              <a className="legacy-button legacy-button-secondary" href="/support">
                <LifeBuoy size={18} strokeWidth={1.8} />
                <span>Need help?</span>
              </a>
            </div>
            <p className="legacy-action-hint">
              Verification is completed in Discord. This page only guides you back safely.
            </p>

            <nav className="legacy-legal" aria-label="Legal">
              <a href="/legal/portal/terms">Terms</a>
              <a href="/legal/portal/privacy">Privacy</a>
              <a href="/support">Support</a>
            </nav>
          </div>
        </motion.section>

        <SiteFooter className="legacy-footer">
          <p>Secured by Axex&nbsp; • &nbsp;Your IP is checked privately</p>
          <p>
            Running a server?{" "}
            <a
              href="https://discord.com/oauth2/authorize?client_id=1453399273550123050&scope=bot%20applications.commands&permissions=8"
              target="_blank"
              rel="noopener noreferrer"
            >
              Add Axex
            </a>{" "}
            • Not affiliated with Discord Inc.
          </p>
        </SiteFooter>
      </div>
    </motion.main>
  );
}
