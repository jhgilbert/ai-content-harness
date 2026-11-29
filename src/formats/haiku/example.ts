import type { HaikuInput } from "./schema.ts";

export const example: HaikuInput = {
  firstLine: ["Morning", "frost", "on", "glass"],
  secondLine: ["the", { initialism: "TV" }, "hums", "as", "dawn", "breaks"],
  thirdLine: ["steam", "rises", "from", "tea"],
};
