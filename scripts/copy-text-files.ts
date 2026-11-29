// tsc only emits JavaScript, so this copies the text files that the source
// reads at runtime, like a style's ai-instructions.md, into dist.
import { cpSync, statSync } from "node:fs";
import { resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
cpSync(resolve(root, "src"), resolve(root, "dist"), {
  recursive: true,
  filter: (path) => statSync(path).isDirectory() || path.endsWith(".md"),
});
