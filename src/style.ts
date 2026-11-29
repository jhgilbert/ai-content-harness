import { z } from "zod";

/**
 * A writing standard, like Simplified Technical English, that a format can
 * apply to its prose fields with `defineFormat({ style })`.
 */
export interface Style {
  /** The standard's name, like `ASD-STE100 Simplified Technical English`. */
  name: string;
  /** The rules, as told to the AI. Name the standard, and include the rules `check` can't verify. */
  instructions: string;
  /**
   * The messages for each rule that `text` breaks, or none. `label` names the
   * field, like `userStory.goal`, so each message can start with it.
   */
  check(text: string, label: string): string[];
}

/**
 * Marks a string field as prose, so the format's style applies to it. The mark
 * appears in the JSON Schema as `"prose": true`.
 */
export const prose = <T extends z.ZodString>(schema: T): T => schema.meta({ prose: true });

export const isProse = (schema: z.ZodType) => z.globalRegistry.get(schema)?.prose === true;
