import { z } from "zod";
import type { InlineFormatting } from "./content-builder.ts";
import type { OutputType } from "./define-format.ts";

/**
 * A writing standard, like Simplified Technical English, that a format can
 * apply to its prose fields with `defineFormat({ styles })`. A format can
 * combine styles, so each style should cover its own concern.
 */
export interface Style {
  /** The standard's name, like `ASD-STE100 Simplified Technical English`. */
  name: string;
  /** The rules, as told to the AI. Name the standard, and include the rules `check` can't verify. */
  instructions: string;
  /**
   * The output types the style makes sense for. A format with any other
   * `outputType` can't use it, like a style about links in plaintext.
   */
  outputTypes: readonly OutputType[];
  /**
   * The inline Markdown every prose field must allow, like `["link"]` for a
   * style that asks for links. Omit if the style needs none.
   */
  requiresFormatting?: readonly InlineFormatting[];
  /** The messages for each rule that the prose field breaks, or none. */
  check(input: StyleCheckInput): string[];
}

/** One prose field for a style to check. */
export interface StyleCheckInput {
  /** The field's value. */
  text: string;
  /** Names the field, like `userStory.goal`, so each message can start with it. */
  label: string;
  /** The format's output type, so a style that allows more than one can tell whether `text` is inline Markdown. */
  outputType: OutputType;
}

/**
 * Marks a string field as prose, so the format's styles apply to it. The mark
 * appears in the JSON Schema as `"prose": true`.
 */
export const prose = <T extends z.ZodString>(schema: T): T =>
  // Keeps marks like `formatting` from `allowMarkdown()`, which `.meta()` would otherwise replace.
  schema.meta({ ...z.globalRegistry.get(schema), prose: true });

export const isProse = (schema: z.ZodType) => z.globalRegistry.get(schema)?.prose === true;
