import { readFileSync } from "node:fs";

/**
 * Reads a text file that ships with the source, like a style's
 * `ai-instructions.md`. Call it as `readText(new URL("./file.md", import.meta.url))`:
 * the standalone build replaces exactly that form with the file's contents, so
 * the scripts stay a single file.
 */
export const readText = (url: URL) => readFileSync(url, "utf8");
