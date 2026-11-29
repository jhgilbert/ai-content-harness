/** A Markdown link, like `[the Datadog docs](https://docs.datadoghq.com)`. The first group is its text. */
export const MARKDOWN_LINK = /\[([^\]]*)\]\([^)]*\)/g;

/** A URL written out, like `https://docs.datadoghq.com` or `www.datadoghq.com`. */
export const URL_PATTERN = /\b(?:https?:\/\/|www\.)[^\s)\]]+/gi;

/** `text` with each Markdown link replaced by its text, so a link's destination isn't read as prose. */
export const withoutLinkDestinations = (text: string) => text.replace(MARKDOWN_LINK, "$1");
