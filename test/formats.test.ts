import { syllable } from "syllable";
import { describe, expect, it } from "vitest";
import type { OutputType } from "../src/define-format.ts";
import {
  formats,
  getFormat,
  haiku,
  jiraCardDescription,
  jsPackageMigrationGuide,
  linkedInPost,
  presidentDescription,
} from "../src/formats/index.ts";
import { cmuSyllableCountOverrides } from "../src/formats/haiku/cmu-syllable-count-overrides.ts";
import { example as haikuExample } from "../src/formats/haiku/example.ts";
import { manualSyllableCountOverrides } from "../src/formats/haiku/manual-syllable-count-overrides.ts";
import { overrideKey } from "../src/formats/haiku/schema.ts";
import { example } from "../src/formats/jira-card-description/example.ts";
import { example as migrationExample } from "../src/formats/js-package-migration-guide/example.ts";
import { example as linkedInExample } from "../src/formats/linked-in-post/example.ts";
import { example as presidentExample } from "../src/formats/president-description/example.ts";

const SNAPSHOT_EXTENSIONS: Record<OutputType, string> = {
  plaintext: "txt",
  markdown: "md",
  html: "html",
  markdoc: "mdoc",
  json: "json",
};

describe("registered formats", () => {
  const withExamples = formats.filter((format) => format.getInfo().example !== undefined);

  it.each(withExamples.map((format) => [format.name, format] as const))("%s has a valid example", (_name, format) => {
    expect(format.validateJson(format.getInfo().example)).toMatchObject({ success: true });
  });

  // Review changes to these files like code. Update them with `npm test -- -u`.
  it.each(withExamples.map((format) => [format.name, format] as const))(
    "%s renders its example to the snapshot",
    async (name, format) => {
      const { example, outputType } = format.getInfo();
      const extension = SNAPSHOT_EXTENSIONS[outputType];
      await expect(format.jsonToString(example)).toMatchFileSnapshot(`./format-snapshots/${name}.${extension}`);
    },
  );

  it("names are unique", () => {
    const names = formats.map((format) => format.name);
    expect(new Set(names).size).toBe(names.length);
  });

  it("getFormat lists available formats for an unknown name", () => {
    expect(() => getFormat("nope")).toThrow(/jira-card-description/);
  });
});

describe("haiku", () => {
  const validate = (fields: object) => haiku.validateJson({ ...haikuExample, ...fields });

  it("shows the syllables it counted for each word when a line is the wrong length", () => {
    expect(validate({ secondLine: ["the", "fire", "burns", "low", "tonight"] })).toMatchObject({
      success: false,
      issues: [
        {
          path: "secondLine",
          message:
            "secondLine has 6 syllables, but needs 7. Counted as: the (1) fire (1) burns (1) low (1) tonight (2). Change words until the counts add up to 7.",
        },
      ],
    });
  });

  it.each([
    ["proud", 1],
    ["cocoa", 2],
    ["area", 3],
    ["Proud,", 1],
    ["“cocoa”", 2],
    // Inherited from Object.prototype, so it must not be read as an override.
    ["constructor", 3],
  ])("counts %j as %i syllables, as the dictionary says it", (word, count) => {
    const result = validate({ firstLine: [word] });
    expect(result.success === false && result.issues[0]!.message).toContain(`Counted as: ${word} (${count})`);
  });

  it.each(Object.entries(manualSyllableCountOverrides))("counts %j as %i syllables, as set by hand", (word, count) => {
    // The 7-syllable line, so no single word fits it and the count is always shown.
    const result = validate({ secondLine: [word] });
    expect(result.success === false && result.issues[0]!.message).toContain(`Counted as: ${word} (${count})`);
  });

  it.each(Object.entries(manualSyllableCountOverrides))(
    "has a manual override for %j only because the automatic count isn't %i",
    (word, count) => {
      expect(overrideKey(word), "keys are looked up in lowercase, without punctuation around them").toBe(word);
      const automatic = Object.hasOwn(cmuSyllableCountOverrides, word)
        ? cmuSyllableCountOverrides[word]
        : syllable(word);
      expect(automatic, "the CMU overrides or syllable already count it right, so remove it").not.toBe(count);
    },
  );

  it.each([
    [["FBI"], 3],
    [["W"], 3],
    [["WWW"], 9],
    [["FBI,"], 3],
    [["U", "S"], 2],
  ])("counts initialism %j letter by letter, as %i syllables", (initialisms, count) => {
    const result = validate({ firstLine: initialisms.map((initialism) => ({ initialism })) });
    expect(result.success === false && result.issues[0]!.message).toMatch(`has ${count} syllables`);
  });

  it("uses the syllables set by hand, and marks them in the breakdown", () => {
    expect(validate({ firstLine: ["the", { word: "poem", syllables: 2 }, "of", "frost"] })).toMatchObject({
      success: true,
    });
    expect(validate({ firstLine: [{ word: "poem", syllables: 4 }, "of", "frost"] })).toMatchObject({
      success: false,
      issues: [{ message: expect.stringContaining("poem (4, set by hand) of (1) frost (1)") }],
    });
  });

  it.each(["FBI", "NASA", "FBI's", "W"])("asks for an initialism or normal case for %j as a plain word", (word) => {
    const result = validate({ firstLine: [word, "frost", "on", "glass"] });
    expect(result).toMatchObject({ success: false, issues: [{ path: "firstLine[0]" }] });
    expect(result.success === false && result.feedback).toMatch(/is in capitals/);
  });

  it.each(["I", "A", "O", "I'm"])("accepts %j as a plain word", (word) => {
    expect(validate({ firstLine: [word, "watch", "the", "frost", "fall"] })).toMatchObject({ success: true });
  });

  it.each([
    ["two words in one string", { firstLine: ["Morning frost", "on", "glass"] }, "firstLine[0]", /no spaces/],
    ["a number", { thirdLine: ["3", "cups", "of", "tea", "now"] }, "thirdLine[0]", /numbers as words/],
    ["an empty word", { thirdLine: ["", "steam", "rises", "from", "tea"] }, "thirdLine[0]", /must not be empty/],
    ["an empty line", { thirdLine: [] }, "thirdLine", /at least 1 word/],
    ["more words than syllables", { firstLine: ["a", "a", "a", "a", "a", "a"] }, "firstLine", /at most 5 words/],
    ["a lowercase initialism", { firstLine: [{ initialism: "fbi" }] }, "firstLine[0].initialism", /capital letters/],
    ["a line as a string", { firstLine: "Morning frost on glass" }, "firstLine", /array of words/],
    ["a word that isn't a string", { firstLine: [5] }, "firstLine[0]", /a string, an initialism/],
    ["a symbol", { firstLine: ["frost", "&", "glass"] }, "firstLine[1]", /symbols like & or %/],
    ["an emoji", { firstLine: ["frost", "🌸", "glass"] }, "firstLine[1]", /leave out emoji/],
    ["another script", { firstLine: ["frost", "桜"] }, "firstLine[1]", /English letters/],
    ["punctuation on its own", { firstLine: ["frost", "—", "glass"] }, "firstLine[1]", /must contain a letter/],
    ["an abbreviation", { firstLine: ["Dr.", "frost", "on", "glass"] }, "firstLine[0]", /Spell it out/],
    ["a Roman numeral", { firstLine: ["XIV", "frost"] }, "firstLine[0]", /Roman numeral/],
    ["a count of 0", { firstLine: [{ word: "poem", syllables: 0 }] }, "firstLine[0].syllables", /at least 1/],
    ["a fractional count", { firstLine: [{ word: "fire", syllables: 1.5 }] }, "firstLine[0].syllables", /whole/],
    ["capitals in a set word", { firstLine: [{ word: "FBI", syllables: 3 }] }, "firstLine[0].word", /in capitals/],
    ["an initialism with a count", { firstLine: [{ initialism: "FBI", syllables: 3 }] }, "firstLine[0]", /unknown/],
  ])("rejects %s", (_label, fields, path, message) => {
    const result = validate(fields);
    expect(result).toMatchObject({
      success: false,
      issues: expect.arrayContaining([expect.objectContaining({ path })]),
    });
    expect(result.success === false && result.feedback).toMatch(message);
  });

  it.each([
    ["a word", ["the", "FBI", "knocks", "at", "dawn"]],
    ["an object", ["the", { initialism: "FBI", syllables: 3 }, "knocks", "at", "dawn"]],
  ])("doesn't count syllables until every word is valid, with a bad %s", (_label, secondLine) => {
    const result = validate({ secondLine });
    expect(result.success === false && result.issues).toHaveLength(1);
  });

  it("accepts a haiku punctuated like prose, with quotation marks", () => {
    const story = {
      firstLine: ['"Rule', "one:", "Obey", 'me."'],
      secondLine: ["The", "robot", "read", "it,", "then", "wrote:"],
      thirdLine: ['"Rule', "two:", "Ignore", 'one."'],
    };
    expect(haiku.jsonToString(story)).toBe(
      '"Rule one: Obey me."\nThe robot read it, then wrote:\n"Rule two: Ignore one."\n',
    );
  });

  it.each(["hmm.", "café,", "o'er", "snow-covered"])("accepts %j as a word", (word) => {
    // One word is too short for the line, so the only issue should be the line's count, not the word.
    const result = validate({ firstLine: [word] });
    expect(result.success === false && result.issues.map((issue) => issue.path)).toEqual(["firstLine"]);
  });
});

describe("jira-card-description", () => {
  it("rejects too many open questions", () => {
    const result = jiraCardDescription.validateJson({
      ...example,
      openQuestions: ["A?", "B?", "C?", "D?", "E?"],
    });
    expect(result).toMatchObject({
      success: false,
      issues: [{ path: "openQuestions", message: "include at most 4 open questions" }],
    });
  });

  it("omits the open questions section when there are none", () => {
    const { openQuestions: _omitted, ...rest } = example;
    expect(jiraCardDescription.jsonToString(rest)).not.toContain("Open questions");
  });

  it("applies Simplified Technical English to its prose fields", () => {
    const result = jiraCardDescription.validateJson({
      ...example,
      userStory: { ...example.userStory, goal: "utilize the export" },
      openQuestions: ["Should we shut it?"],
    });
    expect(result).toMatchObject({
      success: false,
      issues: [
        {
          path: "userStory.goal",
          message: `userStory.goal uses "utilize", which isn't Simplified Technical English. Use "use" instead.`,
        },
        {
          path: "openQuestions[0]",
          message: `each openQuestions item uses "shut", which isn't Simplified Technical English. Use "close" instead.`,
        },
      ],
    });
  });

  it("keeps URLs out of its prose fields", () => {
    const result = jiraCardDescription.validateJson({
      ...example,
      openQuestions: ["Should we follow https://docs.datadoghq.com?"],
    });
    expect(result).toMatchObject({
      success: false,
      issues: [
        { path: "openQuestions[0]", message: expect.stringContaining('shows the URL "https://docs.datadoghq.com"') },
      ],
    });
  });

  it("renders links in the summary and user story, and doesn't count their URLs toward the summary's length", () => {
    const output = jiraCardDescription.jsonToString({
      ...example,
      summary: "Follow [the Datadog docs](https://docs.datadoghq.com/account_management/users/) for exports",
      userStory: { ...example.userStory, goal: "export members as in [the export docs](https://example.com/export)" },
    });
    expect(output).toContain(
      "**Follow [the Datadog docs](https://docs.datadoghq.com/account_management/users/) for exports**",
    );
    expect(output).toContain("I want to export members as in [the export docs](https://example.com/export), so");
  });

  it("renders links in acceptance criteria and open questions", () => {
    const output = jiraCardDescription.jsonToString({
      ...example,
      acceptanceCriteria: [
        "Given I am an admin, when I click Export, then a CSV downloads as in [the export docs](https://example.com/export).",
      ],
      openQuestions: ["Should we follow [the Datadog docs](https://docs.datadoghq.com)?"],
    });
    expect(output).toContain("as in [the export docs](https://example.com/export).");
    expect(output).toContain("- Should we follow [the Datadog docs](https://docs.datadoghq.com)?");
  });

  it("renders any AI context verbatim, without applying styles or a length limit", () => {
    const aiContext = [
      "## Utilize https://docs.datadoghq.com prior to starting",
      "```ts",
      "export const x = 1;",
      "```",
      "word ".repeat(2000),
    ].join("\n");
    const output = jiraCardDescription.jsonToString({ ...example, aiContext });
    expect(output).toContain(`### AI context\n\n\`\`\`\`\n${aiContext}\n\`\`\`\`\n`);
  });

  it("omits the AI context section when there is none", () => {
    const { aiContext: _omitted, ...rest } = example;
    expect(jiraCardDescription.jsonToString(rest)).not.toContain("AI context");
  });

  it("rejects empty AI context", () => {
    const result = jiraCardDescription.validateJson({ ...example, aiContext: "" });
    expect(result).toMatchObject({
      success: false,
      issues: [{ path: "aiContext", message: "aiContext must not be empty. Omit it instead." }],
    });
  });

  it("rejects formatting other than code and links", () => {
    const result = jiraCardDescription.validateJson({ ...example, openQuestions: ["Should this be **bold**?"] });
    expect(result).toMatchObject({
      success: false,
      issues: [
        {
          path: "openQuestions[0]",
          message: "each open question must not use strong formatting (allowed: code, link)",
        },
      ],
    });
  });

  it("states its styles in the instructions", () => {
    expect(jiraCardDescription.getInfo()).toMatchObject({
      styles: ["ASD-STE100 Simplified Technical English", "Readable links"],
    });
    expect(jiraCardDescription.getInfo().instructions).toContain("## Writing style");
  });

  describe("checks punctuation on the text a reader sees, not on Markdown syntax", () => {
    const issuePaths = (patch: object) => {
      const result = jiraCardDescription.validateJson({ ...example, ...patch });
      return result.success ? [] : result.issues.map((issue) => issue.path);
    };

    it("accepts an open question whose `?` is in a link's text", () => {
      expect(issuePaths({ openQuestions: ["Should we link to [the FAQ?](https://example.com/faq)"] })).toEqual([]);
    });

    it("rejects a summary whose final period is in a link's text", () => {
      expect(issuePaths({ summary: "Export members as in [the spec v1.](https://example.com)" })).toEqual(["summary"]);
    });

    it("accepts an acceptance criterion whose final period is in a link's text", () => {
      const criterion = "Given an admin, when they export, then the file matches [the spec v1.](https://example.com)";
      expect(issuePaths({ acceptanceCriteria: [criterion] })).toEqual([]);
    });

    it("states the acceptance criteria pattern in the schema, since a refine check doesn't appear there", () => {
      expect(JSON.stringify(jiraCardDescription.getInfo().jsonSchema)).toContain("Given ..., when ..., then ....");
    });
  });
});

describe("js-package-migration-guide", () => {
  it("states its style in the instructions", () => {
    expect(jsPackageMigrationGuide.getInfo()).toMatchObject({ styles: ["ASD-STE100 Simplified Technical English"] });
    expect(jsPackageMigrationGuide.getInfo().instructions).toContain("## Writing style");
  });

  it("checks table descriptions with Simplified Technical English, and allows links in them", () => {
    const whatsNew = [
      {
        id: "a",
        name: "Zod Mini",
        description: "Published at `zod/mini`, see [the Zod Mini docs](https://zod.dev/mini)",
      },
      { id: "b", name: "Metadata", description: "Registries in order to attach data to schemas" },
    ];
    expect(jsPackageMigrationGuide.validateJson({ ...migrationExample, whatsNew, codeExamples: [] })).toMatchObject({
      success: false,
      issues: [
        {
          path: "whatsNew[1].description",
          message: `each whatsNew description uses "in order to", which isn't Simplified Technical English. Use "to" instead.`,
        },
      ],
    });
  });

  it("allows only code in table names", () => {
    const whatsNew = [{ id: "a", name: "[Zod Mini](https://zod.dev/mini)", description: "A tree-shakable API" }];
    expect(jsPackageMigrationGuide.validateJson({ ...migrationExample, whatsNew, codeExamples: [] })).toMatchObject({
      success: false,
      issues: [{ path: "whatsNew[0].name" }],
    });
  });

  it.each(["2.0.0", "3.0.0-beta.1", "1.4.2+build.7"])("accepts version %s", (version) => {
    const prerequisites = {};
    expect(jsPackageMigrationGuide.validateJson({ ...migrationExample, version, prerequisites })).toMatchObject({
      success: true,
    });
  });

  it.each(["v2.0.0", "2.0", "02.0.0"])("rejects version %s", (version) => {
    expect(jsPackageMigrationGuide.validateJson({ ...migrationExample, version })).toMatchObject({
      success: false,
      issues: [{ path: "version" }],
    });
  });

  it("requires at least one whatsNew item", () => {
    expect(jsPackageMigrationGuide.validateJson({ ...migrationExample, whatsNew: [] })).toMatchObject({
      success: false,
      issues: [{ path: "whatsNew", message: "include at least 1 whatsNew item" }],
    });
  });

  it("rejects table cells that end with a period", () => {
    expect(
      jsPackageMigrationGuide.validateJson({
        ...migrationExample,
        breakingChanges: [{ id: "node-18", name: "Node.js 18", description: "Support was dropped." }],
        codeExamples: [],
      }),
    ).toMatchObject({
      success: false,
      issues: [{ path: "breakingChanges[0].description" }],
    });
  });

  it("allows a pipe in a table cell", () => {
    const guide = {
      ...migrationExample,
      whatsNew: [{ id: "unions", name: "Unions", description: "Works with `string | number` types" }],
    };
    expect(jsPackageMigrationGuide.validateJson(guide)).toMatchObject({ success: true });
    expect(jsPackageMigrationGuide.jsonToString(guide)).toContain("- Works with `string | number` types");
  });

  it("names a missing table cell", () => {
    expect(
      jsPackageMigrationGuide.validateJson({ ...migrationExample, whatsNew: [{ id: "zod-mini", name: "Zod Mini" }] }),
    ).toMatchObject({
      success: false,
      issues: [
        { path: "whatsNew[0].description", message: "each whatsNew description is required and must be a string" },
      ],
    });
  });

  it.each([
    ["name", 50],
    ["description", 100],
  ] as const)("limits each %s to %i characters", (cell, maxLength) => {
    const row = (length: number) => ({
      id: "row",
      name: "Name",
      description: "Description",
      [cell]: "a".repeat(length),
    });
    expect(jsPackageMigrationGuide.validateJson({ ...migrationExample, whatsNew: [row(maxLength)] })).toMatchObject({
      success: true,
    });
    expect(jsPackageMigrationGuide.validateJson({ ...migrationExample, whatsNew: [row(maxLength + 1)] })).toMatchObject(
      { success: false, issues: [{ path: `whatsNew[0].${cell}` }] },
    );
  });

  it.each(["https://zod.dev/v3", "./zod-3.0.0.md", "../guides/zod-3.md", "/guides/zod-3"])(
    "accepts guideUrl %s",
    (guideUrl) => {
      const prerequisites = { minimumVersion: { version: "3.0.0", guideUrl } };
      expect(jsPackageMigrationGuide.validateJson({ ...migrationExample, prerequisites })).toMatchObject({
        success: true,
      });
    },
  );

  it.each(["javascript:alert(1)", "zod-3.0.0.md", "./zod 3.md", "ftp://example.com/guide"])(
    "rejects guideUrl %s",
    (guideUrl) => {
      const prerequisites = { minimumVersion: { version: "3.0.0", guideUrl } };
      expect(jsPackageMigrationGuide.validateJson({ ...migrationExample, prerequisites })).toMatchObject({
        success: false,
        issues: [{ path: "prerequisites.minimumVersion.guideUrl" }],
      });
    },
  );

  it.each(["4.0.0", "4.1.0"])("rejects a minimum version of %s for a 4.0.0 guide", (version) => {
    const result = jsPackageMigrationGuide.validateJson({
      ...migrationExample,
      prerequisites: { minimumVersion: { version } },
    });
    expect(result).toMatchObject({ success: false, issues: [{ path: "prerequisites.minimumVersion.version" }] });
    expect(result.success === false && result.feedback).toMatch(/below the target version 4\.0\.0/);
  });

  it("leaves out the guide sentence without a guideUrl", () => {
    const markdown = jsPackageMigrationGuide.jsonToString({
      ...migrationExample,
      prerequisites: { minimumVersion: { version: "3.0.0" } },
    });
    expect(markdown).toContain("You must be on `zod@3.0.0` or newer.\n");
    expect(markdown).not.toContain("migration guide for");
  });

  it("omits the prerequisites section when there are none", () => {
    const { prerequisites: _omitted, ...rest } = migrationExample;
    const markdown = jsPackageMigrationGuide.jsonToString(rest);
    expect(markdown).not.toContain("Prerequisites");
    expect(markdown).toContain("### Replace `z.nativeEnum()` with `z.enum()`");
  });

  it("omits the breaking changes section when there are none", () => {
    const { breakingChanges: _omitted, codeExamples: _examples, ...rest } = migrationExample;
    expect(jsPackageMigrationGuide.jsonToString(rest)).not.toContain("Breaking changes");
  });

  it("omits the upgrade instructions section when there is nothing to show", () => {
    const { prerequisites: _prerequisites, codeExamples: _examples, ...rest } = migrationExample;
    expect(jsPackageMigrationGuide.jsonToString(rest)).not.toContain("Upgrade instructions");
  });
});

describe("js-package-migration-guide change IDs", () => {
  const nativeEnum = migrationExample.codeExamples![1]!;

  it("lets a code example refer to a whatsNew change", () => {
    const guide = {
      ...migrationExample,
      codeExamples: [{ ...nativeEnum, changeId: "top-level-string-formats" }],
    };
    expect(jsPackageMigrationGuide.validateJson(guide)).toMatchObject({ success: true });
  });

  it("rejects a changeId that matches no change, and lists the valid ones", () => {
    const result = jsPackageMigrationGuide.validateJson({
      ...migrationExample,
      codeExamples: [{ ...nativeEnum, changeId: "nativeEnum" }],
    });
    expect(result).toMatchObject({ success: false, issues: [{ path: "codeExamples[0].changeId" }] });
    expect(result.success === false && result.feedback).toMatch(/doesn't match any change; use one of: .*native-enum/);
  });

  it("rejects an id used in both tables", () => {
    const result = jsPackageMigrationGuide.validateJson({
      ...migrationExample,
      whatsNew: [{ id: "native-enum", name: "Enums", description: "Enum-like objects work with `z.enum()`" }],
    });
    expect(result).toMatchObject({
      success: false,
      issues: [{ path: "breakingChanges[7].id", message: expect.stringMatching(/used more than once/) }],
    });
  });

  it.each(["Native-Enum", "native_enum", "native enum", "-native"])("rejects id %s", (id) => {
    const whatsNew = [{ ...migrationExample.whatsNew[0]!, id }];
    expect(jsPackageMigrationGuide.validateJson({ ...migrationExample, whatsNew })).toMatchObject({
      success: false,
      issues: [{ path: "whatsNew[0].id" }],
    });
  });
});

describe("js-package-migration-guide code examples", () => {
  const shared = {
    changeId: "native-enum",
    reason: "`z.enum()` now accepts enum-like objects, so `z.nativeEnum()` is deprecated.",
    before: "const Color = z.nativeEnum(ColorEnum);",
    after: "const Color = z.enum(ColorEnum);",
  };
  const replace = { ...shared, action: "replace", from: "z.nativeEnum()", to: "z.enum()" };
  const update = { ...shared, action: "update", api: "z.nativeEnum()", after: "const Color = z.nativeEnum(Other);" };
  const render = (example: object) =>
    jsPackageMigrationGuide.jsonToString({ ...migrationExample, codeExamples: [example] });
  const validate = (example: object) =>
    jsPackageMigrationGuide.validateJson({ ...migrationExample, codeExamples: [example] });

  it.each([
    [replace, "### Replace `z.nativeEnum()` with `z.enum()`"],
    [{ ...replace, action: "rename" }, "### Rename `z.nativeEnum()` to `z.enum()`"],
    [
      {
        ...shared,
        action: "move",
        api: "z",
        fromModule: "zod",
        toModule: "zod/v4",
        before: 'import { z } from "zod";',
        after: 'import { z } from "zod/v4";',
      },
      "### Import `z` from `zod/v4`",
    ],
    [{ ...shared, action: "remove", api: "z.nativeEnum()" }, "### Remove `z.nativeEnum()`"],
    [update, "### Update uses of `z.nativeEnum()`"],
  ])("builds the heading for %o", (example, expected) => {
    expect(render(example)).toContain(`${expected}\n`);
  });

  it("renders before and after in one fenced block", () => {
    expect(render(replace)).toContain(
      "```ts\n// Before\nconst Color = z.nativeEnum(ColorEnum);\n\n// After\nconst Color = z.enum(ColorEnum);\n```",
    );
  });

  it("renders a removal without after as plain code", () => {
    const { after: _omitted, ...rest } = shared;
    const markdown = render({ ...rest, action: "remove", api: "z.nativeEnum()" });
    expect(markdown).toContain("```ts\nconst Color = z.nativeEnum(ColorEnum);\n```");
  });

  it.each([
    ["an unknown action", { action: "deprecate" }, "action", /must be one of replace, rename, move, remove, update/],
    ["a reason with two sentences", { reason: "It changed. Use the new one." }, "reason", /one sentence/],
    ["a reason with no period", { reason: "It changed" }, "reason", /end with a period/],
    ["a reason with bold text", { reason: "It **changed**." }, "reason", /must not use strong formatting/],
    ["a reason that is too long", { reason: `${"a".repeat(150)}.` }, "reason", /at most 150 characters/],
    ["an API name with backticks", { from: "`z.nativeEnum()`" }, "from", /bare code/],
    ["an API name with spaces", { to: "the enum function" }, "to", /bare code/],
    ["a code fence in the code", { before: "```ts\nz.nativeEnum(E)\n```" }, "before", /code fences are added for you/],
    ["code with a trailing newline", { after: "z.enum(E)\n" }, "after", /blank lines/],
    ["too many lines", { before: `z.nativeEnum(E)${"\n//".repeat(15)}` }, "before", /at most 15 lines/],
    ["an unsupported language", { language: "python" }, "language", /must be one of ts, tsx, js, jsx/],
    ["before that doesn't use from", { before: "const Color = z.string();" }, "before", /must use `z.nativeEnum\(\)`/],
    ["after that still uses from", { after: "z.enum(z.nativeEnum(E))" }, "after", /must not use `z.nativeEnum\(\)`/],
    ["after that doesn't use to", { after: "const Color = z.string();" }, "after", /must use `z.enum\(\)`/],
  ])("rejects %s", (_label, fields, field, message) => {
    const result = validate({ ...replace, ...fields });
    expect(result).toMatchObject({ success: false, issues: [{ path: `codeExamples[0].${field}` }] });
    expect(result.success === false && result.feedback).toMatch(message);
  });

  it("rejects identical before and after", () => {
    const result = validate({ ...update, after: update.before });
    expect(result).toMatchObject({ success: false, issues: [{ path: "codeExamples[0].after" }] });
    expect(result.success === false && result.feedback).toMatch(/must differ from before/);
  });

  it("rejects an update whose after no longer uses the API", () => {
    const result = validate({ ...update, after: "const Color = z.enum(ColorEnum);" });
    expect(result).toMatchObject({ success: false, issues: [{ path: "codeExamples[0].after" }] });
    expect(result.success === false && result.feedback).toMatch(/must use `z.nativeEnum\(\)`/);
  });

  it("allows at most 12 code examples", () => {
    const codeExamples = Array.from({ length: 13 }, () => replace);
    expect(jsPackageMigrationGuide.validateJson({ ...migrationExample, codeExamples })).toMatchObject({
      success: false,
      issues: [{ path: "codeExamples", message: "include at most 12 codeExamples" }],
    });
  });

  it.each([replace, update])("checks the reason with Simplified Technical English, whatever the action", (example) => {
    const result = validate({ ...example, reason: "Utilize `z.enum()`, since `z.nativeEnum()` is deprecated." });
    expect(result).toMatchObject({
      success: false,
      issues: [
        {
          path: "codeExamples[0].reason",
          message: `each codeExamples reason uses "Utilize", which isn't Simplified Technical English. Use "use" instead.`,
        },
      ],
    });
  });

  it("allows a link in the reason, and doesn't count its URL toward the limit", () => {
    const reason = `\`z.enum()\` now accepts [enum-like objects](https://zod.dev/api?id=enums${"#x".repeat(60)}).`;
    expect(render({ ...replace, reason })).toContain("[enum-like objects](https://zod.dev/api?id=enums");
  });

  it("accepts a reason whose final period is in a link's text", () => {
    const reason = "`z.enum()` now accepts [enum-like objects, as in TypeScript.](https://zod.dev/api)";
    expect(validate({ ...replace, reason })).toMatchObject({ success: true });
  });

  it("rejects a table description whose final period is in a link's text", () => {
    const whatsNew = [{ id: "a", name: "Zod Mini", description: "See [the Zod Mini docs.](https://zod.dev/mini)" }];
    expect(jsPackageMigrationGuide.validateJson({ ...migrationExample, whatsNew, codeExamples: [] })).toMatchObject({
      success: false,
      issues: [{ path: "whatsNew[0].description", message: "each whatsNew description must not end with a period" }],
    });
  });
});

describe("president-description", () => {
  const render = (fields: object) => presidentDescription.jsonToString({ ...presidentExample, ...fields });
  const validate = (fields: object) => presidentDescription.validateJson({ ...presidentExample, ...fields });
  const { died: _died, ...living } = presidentExample;
  const [firstTerm, secondTerm] = presidentExample.terms;

  it.each([
    [[1], "the 1st president"],
    [[2], "the 2nd president"],
    [[3], "the 3rd president"],
    [[11], "the 11th president"],
    [[22, 24], "the 22nd and 24th president"],
    [[43], "the 43rd president"],
  ])("writes numbers %j as %s", (numbers, expected) => {
    expect(render({ numbers })).toContain(`was ${expected} of the United States.`);
  });

  it("leaves out the death year for a living president", () => {
    expect(presidentDescription.jsonToString(living)).toContain("\nHe was born in 1732.\n");
  });

  it("conjugates for they", () => {
    expect(render({ pronoun: "they" })).toContain("They were born in 1732, and they died in 1799.");
  });

  it.each([
    [[], "with no vice president"],
    [["Spiro Agnew", "Gerald Ford"], "with Spiro Agnew and Gerald Ford as vice presidents"],
  ])("writes vice presidents %j", (vicePresidents, expected) => {
    expect(render({ terms: [{ ...firstTerm, vicePresidents }] })).toContain(
      `- April 30, 1789 to March 4, 1793, ${expected}\n`,
    );
  });

  it("writes a term in progress", () => {
    const terms = [firstTerm, { start: "1793-03-04", vicePresidents: ["John Adams"] }];
    expect(presidentDescription.jsonToString({ ...living, terms })).toContain(
      "- Since March 4, 1793, with John Adams as vice president\n",
    );
  });

  const timeline = (...years: number[]) => years.map((year) => ({ year, event: "Something happened" }));

  it.each([
    ["a date that doesn't exist", { born: "1731-02-29" }, "born", /real date/],
    ["a death before birth", { died: "1700-01-01" }, "died", /after born/],
    ["numbers out of order", { numbers: [24, 22] }, "numbers[1]", /increasing order/],
    ["a term before birth", { terms: [{ ...firstTerm, start: "1700-01-01" }] }, "terms[0].start", /after born/],
    [
      "a term that ends before it starts",
      { terms: [{ ...firstTerm, end: "1789-01-01" }] },
      "terms[0].end",
      /after its start/,
    ],
    [
      "overlapping terms",
      { terms: [firstTerm, { ...secondTerm, start: "1792-01-01" }] },
      "terms[1].start",
      /previous term's end/,
    ],
    ["a term after death", { terms: [{ ...firstTerm, end: "1800-01-01" }] }, "terms[0].end", /after died/],
    ["an open term after death", { terms: [{ ...firstTerm, end: undefined }] }, "terms[0].end", /required when died/],
    ["a timeline out of order", { timeline: timeline(1790, 1780, 1795) }, "timeline[1].year", /in order/],
    ["a timeline year after death", { timeline: timeline(1780, 1790, 1800) }, "timeline[2].year", /\(1732–1799\)/],
    ["a summary of three sentences", { summary: "One. Two. Three." }, "summary", /at most 2 sentences/],
    ["a summary that is too long", { summary: `${"a".repeat(300)}.` }, "summary", /at most 300 characters/],
    [
      "formatting in a cell",
      { knownFor: [{ name: "**War**", description: "Won it" }] },
      "knownFor[0].name",
      /strong formatting/,
    ],
    [
      "a cell that ends with a period",
      { knownFor: [{ name: "War", description: "Won it." }] },
      "knownFor[0].description",
      /end with a period/,
    ],
  ])("rejects %s", (_label, fields, path, message) => {
    const result = validate(fields);
    // A bad date can break several rules at once, so look for this one among them.
    expect(result).toMatchObject({
      success: false,
      issues: expect.arrayContaining([expect.objectContaining({ path })]),
    });
    expect(result.success === false && result.feedback).toMatch(message);
  });

  it("allows an open term only on the last term", () => {
    const terms = [{ start: "1789-04-30", vicePresidents: [] }, secondTerm];
    expect(presidentDescription.validateJson({ ...living, terms })).toMatchObject({
      success: false,
      issues: [{ path: "terms[0].end", message: expect.stringMatching(/except on the last term/) }],
    });
  });
});

describe("linked-in-post", () => {
  const validate = (fields: object) => linkedInPost.validateJson({ ...linkedInExample, ...fields });

  it("renders each field into its sentence", () => {
    const markdown = linkedInPost.jsonToString({
      ...linkedInExample,
      timeframe: "Last month",
      mundaneEvent: "vacuumed my rug",
    });
    expect(markdown).toMatch(/^Last month, I vacuumed my rug\. I had an epiphany/);
  });

  it.each([
    ["a lowercase timeframe", { timeframe: "yesterday" }, "timeframe", /capital letter/],
    ["a timeframe with a comma", { timeframe: "Yesterday," }, "timeframe", /comma is added for you/],
    ["a capitalized mundaneEvent", { mundaneEvent: "Stubbed my toe" }, "mundaneEvent", /lowercase letter/],
    [
      "a mundaneEvent with a period",
      { mundaneEvent: "stubbed my toe." },
      "mundaneEvent",
      /must not end with punctuation/,
    ],
    ["an epiphany with no period", { epiphany: "Toes are universal" }, "epiphany", /end with a period/],
    ["a lesson of two sentences", { lesson: "Keep going. Never stop." }, "lesson", /exactly 1 sentence/],
    ["a lesson that is too long", { lesson: `${"a".repeat(150)}.` }, "lesson", /at most 150 characters/],
    ["formatting in whatDoesMatter", { whatDoesMatter: "what you do **next**" }, "whatDoesMatter", /strong formatting/],
    ["a whatDoesNotMatter that is too long", { whatDoesNotMatter: "a".repeat(81) }, "whatDoesNotMatter", /at most 80/],
  ])("rejects %s", (_label, fields, path, message) => {
    const result = validate(fields);
    expect(result).toMatchObject({
      success: false,
      issues: expect.arrayContaining([expect.objectContaining({ path })]),
    });
    expect(result.success === false && result.feedback).toMatch(message);
  });
});
