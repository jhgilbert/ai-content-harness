// Removes the compiled output in dist, so a renamed or deleted source file
// doesn't leave its old output behind to be published. dist/standalone stays:
// it's committed, and build-standalone.ts replaces it only once the version
// check passes.
import { existsSync, readdirSync, rmSync } from "node:fs";
import { resolve } from "node:path";

const dist = resolve(import.meta.dirname, "../dist");
const entries = existsSync(dist) ? readdirSync(dist) : [];
for (const entry of entries.filter((name) => name !== "standalone")) {
  rmSync(resolve(dist, entry), { recursive: true, force: true });
}
