import { readText } from "../../read-text.ts";
import type { Style } from "../../style.ts";
import { check } from "./check.ts";

export const readableLinks: Style = {
  name: "Readable links",
  instructions: readText(new URL("./ai-instructions.md", import.meta.url)).trim(),
  // Plaintext and JSON have no links, so a URL is the only way to point to a page.
  outputTypes: ["markdown", "markdoc", "html"],
  // The instructions ask the AI to link plain words to the URL.
  requiresFormatting: ["link"],
  check,
};
