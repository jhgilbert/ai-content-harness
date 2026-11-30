import type { Node } from "@markdoc/markdoc";
import { parseInline } from "../../content-builder.ts";
import type { Style } from "../../style.ts";
import { textOf } from "../../utils/inline-markdown.ts";
import { URL_PATTERN } from "../../utils/links.ts";

/** Link text that doesn't say where the link goes. */
const VAGUE_LINK_TEXT = /^(?:here|click here|this|this link|link|this page|read more|more)$/i;

/**
 * Checks for URLs outside a link's destination, including a URL used as link
 * text, and for vague link text. Whether the words describe the page well
 * can't be checked, so that's in `ai-instructions.md` only. A URL in code is
 * allowed, since code like `BASE_URL=https://api.example.com` is a value,
 * not prose.
 */
export const check: Style["check"] = ({ text, label }) => {
  const nodes = parseInline(text);
  // allowMarkdown() already reports text that isn't one line of inline Markdown.
  if (!nodes) return [];
  const { proseTexts, linkTexts } = collect(nodes);
  const messages: string[] = [];
  // Only the link text is prose, so a URL in a link's destination is fine.
  const url = [...proseTexts, ...linkTexts]
    .map((part) => part.match(URL_PATTERN)?.[0])
    .find(Boolean)
    ?.replace(/[.,;:!?]+$/, "");
  if (url) {
    messages.push(
      `${label} shows the URL "${url}". Name the page in plain words, like "the Datadog docs", and link those words to the URL if the field allows links.`,
    );
  }
  for (const linkText of linkTexts.filter((linkText) => VAGUE_LINK_TEXT.test(linkText))) {
    messages.push(`${label} has a link with the text "${linkText}". Make the link text say where the link goes.`);
  }
  return messages;
};

/** The text outside links and code, and each link's text, in order. */
function collect(nodes: readonly Node[], found = { proseTexts: [] as string[], linkTexts: [] as string[] }) {
  for (const node of nodes) {
    if (node.type === "text") found.proseTexts.push(String(node.attributes.content));
    else if (node.type === "link") found.linkTexts.push(textOf(node.children).trim());
    else if (node.type !== "code") collect(node.children, found);
  }
  return found;
}
