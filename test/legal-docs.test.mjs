import { readFile } from "node:fs/promises";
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
