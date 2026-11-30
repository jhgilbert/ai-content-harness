import { syllable } from "syllable";
import { z } from "zod";
import { cmuSyllableCountOverrides } from "./cmu-syllable-count-overrides.ts";
import { manualSyllableCountOverrides } from "./manual-syllable-count-overrides.ts";

/** How many syllables a letter has when it's said on its own, as in an initialism. */
const letterSyllables = (letter: string) => (letter === "W" ? 3 : 1);

/** Abbreviations that `syllable` counts as said, not as spelled out, like "Dr." as 1, not "doctor" as 2. */
const ABBREVIATION = /^(dr|mrs?|ms|jr|sr|st|mt|ft|vs|etc|e\.g|i\.e)\.[,;:!?]*$/i;

/** Capital letters that are words on their own, so `syllable` counts them right. */
const LETTER_WORDS = ["A", "I", "O"];

const WordSchema = z
  .string({ error: "each word must be a string" })
  .min(1, "each word must not be empty")
  .max(30, "each word must be at most 30 characters")
  .regex(/^\S+$/, "each word must be a single word, with no spaces. Put each word in its own string.")
  .regex(/^[^0-9]+$/, "each word must write numbers as words, so their syllables can be counted")
  // Digits are allowed here so they only get the message above. Symbols, emoji, and other scripts count as 0.
  .regex(
    /^[\p{Script=Latin}0-9.,;:!?'"‘’“”()\-–—…]+$/u,
    "each word must be English letters and punctuation. Write symbols like & or % as words, and leave out emoji.",
  )
  // Every word has at least 1 syllable, which the line's word limit relies on.
  .regex(/\p{Script=Latin}/u, "each word must contain a letter. Attach punctuation to a word, like `frost —`.")
  .superRefine((word, ctx) => {
    const letters = word.replace(/[^A-Za-z]/g, "");
    // A run of capitals, like "FBI" or "NASA", or a lone letter, like "W".
    if (/[A-Z]{2,}/.test(word) || (letters.length === 1 && /[A-Z]/.test(letters) && !LETTER_WORDS.includes(letters))) {
      ctx.addIssue({
        code: "custom",
        message: `"${word}" is in capitals. If it's said letter by letter, write it as { "initialism": "${letters.toUpperCase()}" }. If it's said as a word, write it in normal case, like "Nasa". If it's a Roman numeral, write it as words. Whichever you choose, list it with your other decisions when you share the haiku.`,
      });
    }
    if (ABBREVIATION.test(word)) {
      ctx.addIssue({
        code: "custom",
        message: `"${word}" is an abbreviation. Spell it out as it's said, like "doctor" for "Dr.", so its syllables can be counted.`,
      });
    }
  })
  .describe(
    "A word, with any punctuation attached, like `tea,`. Its syllables are counted automatically. Spell out abbreviations as they're said, like `doctor` for `Dr.`.",
  );

const InitialismSchema = z
  .object({
    initialism: z
      .string({ error: "each initialism must be a string" })
      .regex(
        /^[A-Z]{1,10}[.,;:!?]*$/,
        "each initialism must be 1 to 10 capital letters, optionally followed by punctuation, like `FBI,`",
      )
      .describe("Capital letters, said one by one, optionally followed by punctuation, like `FBI,`."),
  })
  .strict()
  .describe(
    "Letters said one by one, like FBI or TV. Each letter is 1 syllable, except W, which is 3. An acronym said as a word, like Nasa, is a plain word instead. How a set of letters is said can't be checked automatically, so list each initialism with your other decisions when you share the haiku.",
  );

const OverrideSchema = z
  .object({
    word: WordSchema,
    syllables: z
      .number({ error: "each syllables must be a number" })
      // Not `.int()`, which fails as a type error, so the union would report its generic message instead.
      .refine(Number.isInteger, "each syllables must be a whole number")
      .min(1, "each syllables must be at least 1")
      .max(7, "each syllables must be at most 7, the length of the longest line"),
  })
  .strict()
  .describe(
    "A word whose syllables are set by hand, for a word the automatic count gets wrong, or that people say differently, like `poem` (1 or 2), `fire`, `hour`, or a name. The count can't be checked automatically, so list each one with your other decisions when you share the haiku. Don't use one just to make a line fit.",
  );

const TokenSchema = z.union([WordSchema, InitialismSchema, OverrideSchema], {
  error:
    'each word must be a string, an initialism, like { "initialism": "FBI" }, or a word with its syllables set by hand, like { "word": "poem", "syllables": 2 }',
});

type Token = z.output<typeof TokenSchema>;

const tokenText = (token: Token) =>
  typeof token === "string" ? token : "initialism" in token ? token.initialism : token.word;

/** The words `syllable` miscounts, with the manual fixes winning over the dictionary's counts. */
const syllableCountOverrides = { ...cmuSyllableCountOverrides, ...manualSyllableCountOverrides };

/** A word with punctuation attached, like `Proud,`, as the overrides key it: `proud`. */
export const overrideKey = (word: string) =>
  word
    .toLowerCase()
    .replace(/[‘’]/g, "'")
    .replace(/^\P{L}+|\P{L}+$/gu, "");

/**
 * The overridden count for a word with punctuation attached, or `syllable`'s
 * guess if it isn't one of the words `syllable` miscounts.
 */
const wordSyllables = (word: string) => {
  const key = overrideKey(word);
  return Object.hasOwn(syllableCountOverrides, key) ? syllableCountOverrides[key]! : syllable(word);
};

const tokenSyllables = (token: Token) => {
  if (typeof token === "string") return wordSyllables(token);
  if ("initialism" in token) {
    return [...token.initialism.replace(/[^A-Z]/g, "")].reduce((sum, letter) => sum + letterSyllables(letter), 0);
  }
  return token.syllables;
};

/** `poem (2, set by hand)`, so a line's overrides are easy to spot. */
const tokenBreakdown = (token: Token, count: number) =>
  `${tokenText(token)} (${count}${typeof token === "object" && "word" in token ? ", set by hand" : ""})`;

/**
 * One line of the haiku, with exactly `syllables` syllables. On a mismatch, the
 * message lists the count for each word, so the AI can see which word the
 * counter disagrees with.
 */
const line = (label: string, syllables: number) =>
  z
    .array(TokenSchema, { error: `${label} must be an array of words` })
    .min(1, `${label} must have at least 1 word`)
    .max(syllables, `${label} must have at most ${syllables} words, since every word has at least 1 syllable`)
    .superRefine((tokens, ctx) => {
      // Counts only once every word is valid, so a bad word doesn't also get a confusing count.
      if (!tokens.every((token) => TokenSchema.safeParse(token).success)) return;
      const counts = tokens.map(tokenSyllables);
      // The sum of the word counts, so the total always matches the breakdown.
      const total = counts.reduce((sum, count) => sum + count, 0);
      if (total !== syllables) {
        const breakdown = tokens.map((token, i) => tokenBreakdown(token, counts[i]!)).join(" ");
        ctx.addIssue({
          code: "custom",
          message: `${label} has ${total} syllables, but needs ${syllables}. Counted as: ${breakdown}. Change words until the counts add up to ${syllables}.`,
        });
      }
    })
    .describe(
      `A line of exactly ${syllables} syllables, as an array of words, which are joined with spaces. Syllables are counted automatically, word by word.`,
    );

export const HaikuSchema = z
  .object({
    firstLine: line("firstLine", 5),
    secondLine: line("secondLine", 7),
    thirdLine: line("thirdLine", 5),
  })
  .strict()
  .describe(
    'An English haiku of three lines, with 5, 7, and 5 syllables. If the haiku tells a story, punctuate it like prose: capitalize the start of each sentence, end sentences with periods, and put speech in quotation marks, as in `"Rule one: Obey me."` / `The robot read it, then wrote:` / `"Rule two: Ignore one."`. A looser, imagistic haiku can leave punctuation out, as in `Morning frost on glass` / `the TV hums as dawn breaks` / `steam rises from tea`. Choose the style yourself. When you share the haiku, end with a short list of the decisions you made, so the human can change any of them: the style, each initialism, and each word whose syllables you set by hand.',
  );

/** What Claude writes. */
export type HaikuInput = z.input<typeof HaikuSchema>;
/** What the renderer receives, after defaults are applied. */
export type Haiku = z.output<typeof HaikuSchema>;

/** The line as plain text, with its words joined by spaces. */
export const lineText = (tokens: Token[]) => tokens.map(tokenText).join(" ");
