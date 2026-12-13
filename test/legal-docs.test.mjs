import { readFile } from "node:fs/promises";
import { createServer } from "node:net";
import { spawn } from "node:child_process";
import { join } from "node:path";
import test from "node:test";
import assert from "node:assert/strict";

const root = process.cwd();
const registrySource = await readFile(join(root, "src/lib/legal-docs.ts"), "utf8");
const legalRoot = join(root, "legal");

const sourceImports = [
  ...registrySource.matchAll(/import\s+\w+\s+from\s+"\.\.\/\.\.\/(legal\/[^?]+)\?raw"/g),
].map(([, source]) => source);
const routes = [...registrySource.matchAll(/route:\s+"([^"]+)"/g)].map(([, route]) => route);
const sourceFiles = sourceImports.map((source) => join(root, source));
const routeSet = new Set(routes);

assert.equal(sourceFiles.length, 10, "the shared registry must list all public documents");
assert.equal(routes.length, 10, "the shared registry must list all public routes");

for (const file of sourceFiles) {
  test(`legal document ${file.slice(legalRoot.length + 1)} is complete`, async () => {
    const source = await readFile(file, "utf8");
    assert.match(source, /^# .+/m);
    assert.match(source, /^Effective date:.+/m);
    assert.match(source, /^Version:.+/m);
    assert.match(source, /^## (?:\d+\. )?Contact\s*$/m);
    assert.match(source, /axex\.support@gmail\.com/);
    assert.match(source, /https:\/\/discord\.gg\/Z7egNYmTYv/);
    assert.doesNotMatch(source, /\[TO CONFIRM|\[CONTACT EMAIL\]|\[OWNER NAME\]|TODO|TBD|lorem/i);
    assert.doesNotMatch(source, /\*\*/);
    assert.doesNotMatch(source, /`/);
  });
}

test("all internal legal links point to the shared route registry", async () => {
  for (const file of sourceFiles) {
    const source = await readFile(file, "utf8");
    for (const [, route] of source.matchAll(/\]\((\/legal[^)]+)\)/g)) {
      assert.ok(routeSet.has(route), `${file} links to unregistered route ${route}`);
    }
  }
});

test("legacy legal routes are permanent redirects to the hub", async () => {
  const terms = await readFile(join(root, "src/routes/terms.tsx"), "utf8");
  const privacy = await readFile(join(root, "src/routes/privacy.tsx"), "utf8");
  for (const source of [terms, privacy]) {
    assert.match(source, /to: "\/legal"/);
    assert.match(source, /statusCode: 308/);
  }
});

test("server-rendered legal routes each render their own h1", async (t) => {
  const routes = [
    ["/legal", "Axex Legal Documents"],
    ["/legal/bot/terms", "Axex Bot Terms of Service"],
    ["/legal/bot/privacy", "Axex Bot Privacy Policy"],
    ["/legal/portal/terms", "Axex Verification Portal Terms of Use"],
    ["/legal/portal/privacy", "Axex Verification Portal Privacy Policy"],
    ["/legal/intelligence/terms", "Axex Account Intelligence Terms of Use"],
    ["/legal/intelligence/privacy", "Axex Account Intelligence Privacy Notice"],
    ["/legal/orbit/terms", "AxexOrbit Terms of Use"],
    ["/legal/orbit/privacy", "AxexOrbit Privacy Policy"],
    ["/legal/data-requests", "Axex Data Requests and Deletion"],
  ];
  const port = await getAvailablePort();
  const server = spawn(process.execPath, [join(root, "server.mjs")], {
    cwd: root,
    env: { ...process.env, HOST: "127.0.0.1", PORT: String(port) },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let output = "";
  server.stdout.on("data", (chunk) => {
    output += chunk;
  });
  server.stderr.on("data", (chunk) => {
    output += chunk;
  });
  t.after(() => server.kill("SIGTERM"));

  await waitForServer(server, port, () => output);
  for (const [path, expectedTitle] of routes) {
    const response = await fetch(`http://127.0.0.1:${port}${path}`);
    assert.equal(response.status, 200, `${path} should render successfully`);
    const html = await response.text();
    const h1s = [...html.matchAll(/<h1[^>]*>(.*?)<\/h1>/gs)].map(([, h1]) =>
      h1
        .replace(/<[^>]+>/g, "")
        .replace(/&amp;/g, "&")
        .trim(),
    );
    assert.deepEqual(h1s, [expectedTitle], `${path} should contain only its own h1`);
    if (path !== "/legal") {
      assert.ok(!h1s.includes("Axex Legal Documents"), `${path} must not render the overview h1`);
    }
  }
});

async function getAvailablePort() {
  const probe = createServer();
  await new Promise((resolve) => probe.listen(0, "127.0.0.1", resolve));
  const { port } = probe.address();
  await new Promise((resolve) => probe.close(resolve));
  return port;
}

async function waitForServer(server, port, getOutput) {
  const deadline = Date.now() + 10_000;
  while (Date.now() < deadline) {
    if (server.exitCode !== null) {
      throw new Error(`SSR server exited before readiness: ${getOutput()}`);
    }
    try {
      const response = await fetch(`http://127.0.0.1:${port}/legal`);
      if (response.status) return;
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
  }
  throw new Error(`SSR server did not become ready: ${getOutput()}`);
}
