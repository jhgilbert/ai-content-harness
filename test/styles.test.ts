import { describe, expect, it } from "vitest";
import { readableLinks } from "../src/styles/readable-links/index.ts";
import { MAX_SENTENCE_WORDS } from "../src/styles/ste/check.ts";
import { ste } from "../src/styles/ste/index.ts";

describe("ste", () => {
  it("rejects a sentence of more than 20 words, and quotes it", () => {
    const text =
      "Should deactivated members be included? Should the export also include every member who was invited to the workspace last year but who has never signed in to it?";
    expect(ste.check(text, "each question")).toEqual([
      'each question has a sentence of 23 words: "Should the export also include every member who was invited to the workspace last year but who has never signed in to it?". Keep each sentence to 20 words or fewer.',
    ]);
  });

  it("accepts a sentence of 20 words", () => {
    expect(ste.check(Array.from({ length: 20 }, () => "word").join(" "), "text")).toEqual([]);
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
    expect(ste.check(`${word} the export`, "goal")).toEqual([
      `goal uses "${word}", which isn't Simplified Technical English. Use "${approved}" instead.`,
    ]);
  });

  it.each(["see who shuttles data", "obtainable", "a terminal"])(
    "doesn't flag %j, which only contains a non-STE word",
    (text) => {
      expect(ste.check(text, "goal")).toEqual([]);
    },
  );

  it.each([
    "See [the docs](https://example.com/ensure-access-prior-to-login).",
    "See https://example.com/utilize-the-export.",
  ])("ignores the URL in %j", (text) => {
    expect(ste.check(text, "goal")).toEqual([]);
  });

  it("checks a link's text", () => {
    expect(ste.check("See [how to utilize the export](https://example.com).", "goal")).toEqual([
      `goal uses "utilize", which isn't Simplified Technical English. Use "use" instead.`,
    ]);
  });
});

describe("readableLinks", () => {
  it.each([
    ["See https://docs.datadoghq.com for details.", "https://docs.datadoghq.com"],
    ["See www.datadoghq.com.", "www.datadoghq.com"],
    ["See [https://docs.datadoghq.com](https://docs.datadoghq.com).", "https://docs.datadoghq.com"],
  ])("rejects the URL in %j", (text, url) => {
    expect(readableLinks.check(text, "goal")).toEqual([
      `goal shows the URL "${url}". Name the page in plain words, like "the Datadog docs", and link those words to the URL if the field allows links.`,
    ]);
  });

  it("accepts a URL as a link's destination", () => {
    expect(readableLinks.check("See [the Datadog docs](https://docs.datadoghq.com).", "goal")).toEqual([]);
  });

  it.each(["here", "Click here", "this link"])("rejects the vague link text %j", (linkText) => {
    expect(readableLinks.check(`See [${linkText}](https://docs.datadoghq.com).`, "goal")).toEqual([
      `goal has a link with the text "${linkText}". Make the link text say where the link goes.`,
    ]);
  });
});

it.each([ste, readableLinks])("names its standard in its instructions", (style) => {
  expect(style.instructions.toLowerCase()).toContain(style.name.toLowerCase());
});

it("states the sentence limit that it checks in its instructions", () => {
  expect(ste.instructions).toContain(`Keep each sentence to ${MAX_SENTENCE_WORDS} words or fewer.`);
});
