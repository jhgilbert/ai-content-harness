import { describe, expect, it } from "vitest";
import { readableLinks } from "../src/styles/readable-links/index.ts";
import { MAX_SENTENCE_WORDS } from "../src/styles/simplified-technical-english/check.ts";
import { simplifiedTechnicalEnglish } from "../src/styles/simplified-technical-english/index.ts";

describe("simplifiedTechnicalEnglish", () => {
  it("rejects a sentence of more than 20 words, and quotes it", () => {
    const text =
      "Should deactivated members be included? Should the export also include every member who was invited to the workspace last year but who has never signed in to it?";
    expect(simplifiedTechnicalEnglish.check({ text, label: "each question", outputType: "markdown" })).toEqual([
      'each question has a sentence of 23 words: "Should the export also include every member who was invited to the workspace last year but who has never signed in to it?". Keep each sentence to 20 words or fewer.',
    ]);
  });

  it("accepts a sentence of 20 words", () => {
    expect(
      simplifiedTechnicalEnglish.check({
        text: Array.from({ length: 20 }, () => "word").join(" "),
        label: "text",
        outputType: "markdown",
      }),
    ).toEqual([]);
  });

  it.each([
    ["utilize", "use"],
    ["Utilizing", "use"],
    ["utilises", "use"],
    ["prior to", "before"],
    ["in order to", "to"],
    ["shut", "close"],
    ["ensured", "make sure"],
  ])("rejects %j and suggests %j", (word, approved) => {
    expect(
      simplifiedTechnicalEnglish.check({ text: `${word} the export`, label: "goal", outputType: "markdown" }),
    ).toEqual([`goal uses "${word}", which isn't Simplified Technical English. Use "${approved}" instead.`]);
  });

  it.each(["see who shuttles data", "obtainable", "a terminal"])(
    "doesn't flag %j, which only contains a non-STE word",
    (text) => {
      expect(simplifiedTechnicalEnglish.check({ text, label: "goal", outputType: "markdown" })).toEqual([]);
    },
  );

  it.each([
    "See [the docs](https://example.com/ensure-access-prior-to-login).",
    "See https://example.com/utilize-the-export.",
  ])("ignores the URL in %j", (text) => {
    expect(simplifiedTechnicalEnglish.check({ text, label: "goal", outputType: "markdown" })).toEqual([]);
  });

  it("checks a link's text", () => {
    expect(
      simplifiedTechnicalEnglish.check({
        text: "See [how to utilize the export](https://example.com).",
        label: "goal",
        outputType: "markdown",
      }),
    ).toEqual([`goal uses "utilize", which isn't Simplified Technical English. Use "use" instead.`]);
  });

  it("doesn't check the words in code", () => {
    expect(
      simplifiedTechnicalEnglish.check({
        text: "Call `ensure(access)` before the export.",
        label: "goal",
        outputType: "markdown",
      }),
    ).toEqual([]);
  });

  it("counts the words in code toward its sentence", () => {
    const text = `Run \`${Array.from({ length: 11 }, () => "x").join(" ")}\` ${Array.from({ length: 9 }, () => "word").join(" ")}.`;
    expect(simplifiedTechnicalEnglish.check({ text, label: "goal", outputType: "markdown" })).toHaveLength(1);
  });

  it("reads plaintext as is, since Markdown in it is literal", () => {
    expect(
      simplifiedTechnicalEnglish.check({
        text: "Call `ensure(access)` before the export.",
        label: "goal",
        outputType: "plaintext",
      }),
    ).toEqual([`goal uses "ensure", which isn't Simplified Technical English. Use "make sure" instead.`]);
  });
});

describe("readableLinks", () => {
  it.each([
    ["See https://docs.datadoghq.com for details.", "https://docs.datadoghq.com"],
    ["See www.datadoghq.com.", "www.datadoghq.com"],
    ["See [https://docs.datadoghq.com](https://docs.datadoghq.com).", "https://docs.datadoghq.com"],
    ["See <https://docs.datadoghq.com>.", "https://docs.datadoghq.com"],
    ["See **https://docs.datadoghq.com**.", "https://docs.datadoghq.com"],
  ])("rejects the URL in %j", (text, url) => {
    expect(readableLinks.check({ text, label: "goal", outputType: "markdown" })).toEqual([
      `goal shows the URL "${url}". Name the page in plain words, like "the Datadog docs", and link those words to the URL if the field allows links.`,
    ]);
  });

  it.each([
    "See [the Datadog docs](https://docs.datadoghq.com).",
    "See [the [beta] docs](https://docs.datadoghq.com/beta).",
    "See [the docs](https://en.wikipedia.org/wiki/Foo_(bar)).",
  ])("accepts a URL as a link's destination in %j", (text) => {
    expect(readableLinks.check({ text, label: "goal", outputType: "markdown" })).toEqual([]);
  });

  it("accepts a URL in code, which is a value, not prose", () => {
    expect(
      readableLinks.check({
        text: "Set `BASE_URL=https://api.example.com` in the env file.",
        label: "goal",
        outputType: "markdown",
      }),
    ).toEqual([]);
  });

  it("rejects vague link text in code", () => {
    expect(
      readableLinks.check({ text: "See [`here`](https://docs.datadoghq.com).", label: "goal", outputType: "markdown" }),
    ).toEqual([`goal has a link with the text "here". Make the link text say where the link goes.`]);
  });

  it("leaves text that isn't inline Markdown to allowMarkdown()", () => {
    expect(
      readableLinks.check({ text: "- See https://docs.datadoghq.com", label: "goal", outputType: "markdown" }),
    ).toEqual([]);
  });

  it.each(["here", "Click here", "this link"])("rejects the vague link text %j", (linkText) => {
    expect(
      readableLinks.check({
        text: `See [${linkText}](https://docs.datadoghq.com).`,
        label: "goal",
        outputType: "markdown",
      }),
    ).toEqual([`goal has a link with the text "${linkText}". Make the link text say where the link goes.`]);
  });
});

it.each([simplifiedTechnicalEnglish, readableLinks])("names its standard in its instructions", (style) => {
  expect(style.instructions.toLowerCase()).toContain(style.name.toLowerCase());
});

it("states the sentence limit that it checks in its instructions", () => {
  expect(simplifiedTechnicalEnglish.instructions).toContain(
    `Keep each sentence to ${MAX_SENTENCE_WORDS} words or fewer.`,
  );
});
