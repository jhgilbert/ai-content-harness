import { defineFormat } from "../../define-format.ts";
import { example } from "./example.ts";
import { render } from "./render.ts";
import { HaikuSchema } from "./schema.ts";

export const haiku = defineFormat({
  name: "haiku",
  version: 1,
  description: "An English haiku: three lines of 5, 7, and 5 syllables, in plain text.",
  outputType: "plaintext",
  schema: HaikuSchema,
  example,
  render,
});

export type { Haiku, HaikuInput } from "./schema.ts";
