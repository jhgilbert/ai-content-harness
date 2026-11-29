import type { Style } from "../../style.ts";
import { URL_PATTERN, withoutLinkDestinations } from "../../utils/links.ts";

/** The longest sentence ASD-STE100 allows in a procedure. `ai-instructions.md` states it too. */
export const MAX_SENTENCE_WORDS = 20;

/**
 * Common words that aren't in the STE dictionary, with the approved word to use
 * instead. The full dictionary is licensed, so it can't be bundled.
 */
const NON_STE_WORDS: [RegExp, string][] = [
  [/\butili[sz](e|es|ed|ing)\b/i, "use"],
  [/\bcommenc(e|es|ed|ing)\b/i, "start"],
  [/\bterminat(e|es|ed|ing)\b/i, "stop"],
  [/\bobtain(s|ed|ing)?\b/i, "get"],
  [/\bensur(e|es|ed|ing)\b/i, "make sure"],
  [/\bshut(s|ting)?\b/i, "close"],
  [/\bprior to\b/i, "before"],
  [/\bin order to\b/i, "to"],
  [/\bapproximately\b/i, "about"],
  [/\bsufficient\b/i, "enough"],
];

/**
 * Checks sentence length and a few common non-STE words. The active voice and
 * the full dictionary can't be checked reliably, so they're in
 * `ai-instructions.md` only. URLs aren't prose, so they're skipped, but a
 * link's text is checked.
 */
export const check: Style["check"] = (input, label) => {
  // Each bare URL still counts as one word of its sentence.
  const text = withoutLinkDestinations(input).replace(URL_PATTERN, "URL");
  const messages: string[] = [];
  for (const sentence of text.split(/(?<=[.!?])\s+/)) {
    const words = sentence.split(/\s+/).filter(Boolean).length;
    if (words > MAX_SENTENCE_WORDS) {
      messages.push(
        `${label} has a sentence of ${words} words: "${sentence}". Keep each sentence to ${MAX_SENTENCE_WORDS} words or fewer.`,
      );
    }
  }
  for (const [pattern, approved] of NON_STE_WORDS) {
    const match = text.match(pattern);
    if (match) {
      messages.push(
        `${label} uses "${match[0]}", which isn't Simplified Technical English. Use "${approved}" instead.`,
      );
    }
  }
  return messages;
};
