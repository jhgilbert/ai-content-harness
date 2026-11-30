import type { Node } from "@markdoc/markdoc";
import { z } from "zod";
import { inlineMarkdownProblems, parseInline, type InlineFormatting } from "../content-builder.ts";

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

/**
 * The text a reader sees in `nodes`: each link's text but not its URL, and
 * code without its backticks. `code` can replace each code span's content.
 */
export function textOf(nodes: readonly Node[], code = (content: string) => content): string {
  return nodes
    .map((node) => {
      if (node.type === "text") return String(node.attributes.content);
      if (node.type === "code") return code(String(node.attributes.content));
      if (node.type === "softbreak" || node.type === "hardbreak") return " ";
      return textOf(node.children, code);
    })
    .join("");
}

/**
 * The text a reader sees in one line of inline Markdown, as `textOf()` gives
 * it. If `source` isn't one line of inline Markdown, it's returned as is,
 * since `allowMarkdown()` already reports that.
 */
export function visibleText(source: string, code?: (content: string) => string): string {
  const nodes = parseInline(source);
  return nodes ? textOf(nodes, code) : source;
}

/**
 * For `.refine()`: whether the text a reader sees in `source` matches
 * `pattern`, so Markdown syntax, like the `)` that ends a link, can't decide a
 * punctuation rule. Unlike `.regex()`, the pattern doesn't appear in the JSON
 * Schema, so state the rule in `.describe()` if the AI needs it up front.
 */
export const visibleTextMatches = (pattern: RegExp) => (source: string) => pattern.test(visibleText(source));
