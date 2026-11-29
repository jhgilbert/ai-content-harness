import { lineText, type Haiku } from "./schema.ts";

// Plaintext has no content builder, and a haiku is just its lines.
export function render(data: Haiku): string {
  return `${[data.firstLine, data.secondLine, data.thirdLine].map(lineText).join("\n")}\n`;
}
