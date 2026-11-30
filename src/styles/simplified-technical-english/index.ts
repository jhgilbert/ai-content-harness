import { OUTPUT_TYPES } from "../../define-format.ts";
import { readText } from "../../read-text.ts";
import type { Style } from "../../style.ts";
import { check } from "./check.ts";

export const simplifiedTechnicalEnglish: Style = {
  name: "ASD-STE100 Simplified Technical English",
  instructions: readText(new URL("./ai-instructions.md", import.meta.url)).trim(),
  // Plain, simple sentences suit any output.
  outputTypes: OUTPUT_TYPES,
  check,
};
