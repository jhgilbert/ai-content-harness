import { describe, expect, it } from "vitest";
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
});

it("states the sentence limit that it checks in its instructions", () => {
  expect(ste.instructions).toContain(`Keep each sentence to ${MAX_SENTENCE_WORDS} words or fewer.`);
});

it("names its standard in its instructions", () => {
  expect(ste.instructions).toContain(ste.name);
});
