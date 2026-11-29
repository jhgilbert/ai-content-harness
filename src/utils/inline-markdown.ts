import { z } from "zod";
import { inlineMarkdownProblems, type InlineFormatting } from "../content-builder.ts";

/**
 * Lets a string field hold one line of inline Markdown that uses only `allowed`
 * formatting, like `["code", "link"]`. The field is marked with what it allows,
 * which appears in the JSON Schema as `"formatting"`, so `defineFormat()` can
 * check that its styles have what they need. `label` starts each message.
 */
export const allowMarkdown = <T extends z.ZodString>(
  schema: T,
  label: string,
  allowed: readonly InlineFormatting[],
): T =>
  schema
    .superRefine((text, ctx) => {
      for (const problem of inlineMarkdownProblems(text, allowed)) {
        ctx.addIssue({ code: "custom", message: `${label} ${problem}` });
      }
    })
    // Keeps marks like `prose`, which `.meta()` would otherwise replace.
    .meta({ ...z.globalRegistry.get(schema), formatting: allowed });

/** The formatting a field marked with `allowMarkdown()` allows, or `undefined` if it isn't marked. */
export const allowedFormatting = (schema: z.ZodType) =>
  z.globalRegistry.get(schema)?.formatting as readonly InlineFormatting[] | undefined;
