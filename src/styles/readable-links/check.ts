import type { Style } from "../../style.ts";
import { MARKDOWN_LINK, URL_PATTERN, withoutLinkDestinations } from "../../utils/links.ts";

/** Link text that doesn't say where the link goes. */
const VAGUE_LINK_TEXT = /^(?:here|click here|this|this link|link|this page|read more|more)$/i;

/**
 * Checks for URLs outside a link's destination, including a URL used as link
 * text, and for vague link text. Whether the words describe the page well
 * can't be checked, so that's in `ai-instructions.md` only.
 */
export const check: Style["check"] = (text, label) => {
  const messages: string[] = [];
  const linkTexts = [...text.matchAll(MARKDOWN_LINK)].map((match) => match[1]!.trim());
  // Only the link text is prose, so a URL in a link's destination is fine.
  const url = withoutLinkDestinations(text)
    .match(URL_PATTERN)?.[0]
    .replace(/[.,;:!?]+$/, "");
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
