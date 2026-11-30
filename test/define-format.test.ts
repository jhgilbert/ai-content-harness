import { describe, expect, it } from "vitest";
import { z } from "zod";
import { defineFormat, FormatValidationError, OUTPUT_TYPES } from "../src/define-format.ts";
import { prose, type Style } from "../src/style.ts";
import { allowMarkdown } from "../src/utils/inline-markdown.ts";

const questions = defineFormat({
  name: "question-list",
  version: 1,
  description: "Up to four questions.",
  outputType: "json",
  schema: z.object({
    items: z.array(z.string().endsWith("?", "each item must end with `?`")).max(4, "include at most 4 items"),
  }),
  example: { items: ["Why?"] },
});

describe("defineFormat", () => {
  it.each([0, 1.5, -1])("rejects version %s", (version) => {
    expect(() =>
      defineFormat({
        name: "bad",
        version,
        description: "",
        outputType: "json",
        schema: z.object({}),
      }),
    ).toThrow('Format "bad" has version');
  });

  it("lists the supported output types", () => {
    expect(OUTPUT_TYPES).toEqual(["plaintext", "markdown", "html", "markdoc", "json"]);
  });

  it("requires an outputType", () => {
    expect(() =>
      // @ts-expect-error `outputType` is required.
      defineFormat({
        name: "bad",
        version: 1,
        description: "",
        schema: z.object({}),
      }),
    ).toThrow('Format "bad" has no outputType');
  });

  it("rejects an unknown outputType", () => {
    expect(() =>
      defineFormat({
        name: "bad",
        version: 1,
        description: "",
        // @ts-expect-error `outputType` must be one of OUTPUT_TYPES.
        outputType: "yaml",
        schema: z.object({}),
        render: () => "",
      }),
    ).toThrow('Format "bad" has outputType "yaml"; use one of plaintext, markdown, html, markdoc, json');
  });

  it("requires a render function for output other than JSON", () => {
    expect(() =>
      // @ts-expect-error `render` is required unless `outputType` is `json`.
      defineFormat({
        name: "bad",
        version: 1,
        description: "",
        outputType: "markdown",
        schema: z.object({}),
      }),
    ).toThrow('Format "bad" has outputType "markdown", so it needs a render function');
  });

  it("accepts a valid document", () => {
    expect(questions.validateJson({ items: ["Why?", "How?"] })).toEqual({
      success: true,
      data: { items: ["Why?", "How?"] },
    });
  });

  it("accepts a raw JSON string", () => {
    expect(questions.validateJson('{"items":["Why?"]}').success).toBe(true);
  });

  it("reports malformed JSON as feedback instead of throwing", () => {
    const result = questions.validateJson("{nope");
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.issues[0]?.message).toMatch(/not valid JSON/);
    }
  });

  it("reports each issue with a readable path", () => {
    const result = questions.validateJson({ items: ["Why?", "Because."] });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.issues).toEqual([{ path: "items[1]", message: "each item must end with `?`" }]);
      expect(result.feedback).toContain("items[1]");
    }
  });

  it("exposes schema constraints through getInfo()", () => {
    const info = questions.getInfo();
    expect(info.outputType).toBe("json");
    expect(info.jsonSchema).toMatchObject({
      properties: { items: { maxItems: 4, items: { pattern: ".*\\?$" } } },
    });
    expect(info.instructions).toContain("# Output format: question-list v1");
    expect(info.instructions).toContain('"Why?"');
  });

  it("renders JSON when no render function is given", () => {
    expect(questions.jsonToString({ items: ["Why?"] })).toBe(JSON.stringify({ items: ["Why?"] }, null, 2));
  });

  it("renders with the format's render function", () => {
    const list = defineFormat({
      name: "question-list",
      version: 1,
      description: "",
      outputType: "markdown",
      schema: z.object({ items: z.array(z.string()) }),
      render: (data) => data.items.map((item) => `- ${item}`).join("\n"),
    });
    expect(list.jsonToString({ items: ["Why?", "How?"] })).toBe("- Why?\n- How?");
  });

  it("passes a content builder for the outputType", () => {
    const definition = {
      name: "note",
      version: 1,
      description: "",
      schema: z.object({ text: z.string() }),
    };
    const markdown = defineFormat({
      ...definition,
      outputType: "markdown",
      render: (data, m) => m.toMarkup(m.document(m.table(["Note"], [[data.text]]))),
    });
    const markdoc = defineFormat({
      ...definition,
      outputType: "markdoc",
      render: (data, m) => m.toMarkup(m.document(m.table(["Note"], [[data.text]]))),
    });
    expect(markdown.jsonToString({ text: "Hi" })).toBe("| Note |\n| ---- |\n| Hi   |\n");
    expect(markdoc.jsonToString({ text: "Hi" })).toBe("{% table %}\n- Note\n---\n- Hi\n{% /table %}\n");
  });

  it("only gives Markdoc tags to markdoc output", () => {
    const tagged = defineFormat({
      name: "tagged",
      version: 1,
      description: "",
      outputType: "markdown",
      schema: z.object({}),
      // @ts-expect-error `tag` isn't available in markdown mode.
      render: (_data, m) => m.toMarkup(m.document(m.tag("note", {}))),
    });
    expect(() => tagged.jsonToString({})).toThrow("tag() isn't available in markdown mode");
  });

  it("passes the format's tags to an html builder", () => {
    const note = defineFormat({
      name: "note",
      version: 1,
      description: "",
      outputType: "html",
      schema: z.object({ text: z.string() }),
      tags: { note: { render: "aside" } },
      render: (data, m) => m.toMarkup(m.document(m.tag("note", {}, m.paragraph(data.text)))),
    });
    expect(note.jsonToString({ text: "Hi" })).toBe("<aside><p>Hi</p></aside>");
  });

  it("only lets an html render use declared tags", () => {
    const untagged = defineFormat({
      name: "untagged",
      version: 1,
      description: "",
      outputType: "html",
      schema: z.object({}),
      // @ts-expect-error `note` isn't in the format's `tags`.
      render: (_data, m) => m.toMarkup(m.document(m.tag("note", {}))),
    });
    expect(() => untagged.jsonToString({})).toThrow("Can't render HTML: Undefined tag: 'note'");
  });

  it("refuses to render an invalid document", () => {
    expect(() => questions.jsonToString({ items: ["Because."] })).toThrow(FormatValidationError);
  });
});

describe("default messages", () => {
  const people = defineFormat({
    name: "people",
    version: 1,
    description: "",
    outputType: "json",
    schema: z
      .object({
        title: z.string().min(1),
        size: z.enum(["small", "large"]),
        people: z
          .array(
            z
              .object({
                name: z.string(),
                age: z.int().max(150),
                tags: z.array(z.string()),
              })
              .strict(),
          )
          .min(1),
        custom: z.string({ error: "custom has its own message" }),
      })
      .strict(),
  });
  const valid = {
    title: "T",
    size: "small",
    people: [{ name: "Ada", age: 36, tags: [] }],
    custom: "c",
  };
  const messageAt = (input: object, path: string) => {
    const result = people.validateJson({ ...valid, ...input });
    return result.success ? undefined : result.issues.find((issue) => issue.path === path)?.message;
  };

  it.each([
    [{ title: undefined }, "title", "title is required and must be a string"],
    [{ title: 3 }, "title", "title must be a string"],
    [{ title: "" }, "title", "title must not be empty"],
    [{ size: "medium" }, "size", "size must be one of small, large"],
    [{ people: [] }, "people", "people must have at least 1 item"],
    [{ people: [3] }, "people[0]", "each people item must be an object"],
    [{ people: [{ name: "Ada", age: 1.5, tags: [] }] }, "people[0].age", "each people age must be a whole number"],
    [{ people: [{ name: "Ada", age: 200, tags: [] }] }, "people[0].age", "each people age must be at most 150"],
    [{ people: [{ name: "Ada", age: 36, tags: [1] }] }, "people[0].tags[0]", "each people tags item must be a string"],
    [
      { people: [{ name: "Ada", age: 36, tags: [], extra: 1 }] },
      "people[0]",
      "each people item has unknown field `extra`",
    ],
    [{ more: 1, extra: 2 }, "", "the document has unknown fields `more`, `extra`"],
    [{ custom: 3 }, "custom", "custom has its own message"],
  ])("words %o at %s", (input, path, message) => {
    expect(messageAt(input, path)).toBe(message);
  });
});

describe("styles", () => {
  const shouting: Style = {
    name: "Calm English",
    instructions: "Don't use exclamation marks.",
    outputTypes: ["json"],
    check: ({ text, label }) => (text.includes("!") ? [`${label} must not contain "!"`] : []),
  };

  const notes = defineFormat({
    name: "notes",
    version: 1,
    description: "",
    outputType: "json",
    styles: [shouting],
    schema: z.object({
      title: prose(z.string()),
      id: z.string(),
      sections: z.array(z.object({ body: prose(z.string()).optional() })).default([]),
    }),
  });

  it("checks each prose field, at its own path", () => {
    const result = notes.validateJson({ title: "Hi!", id: "a!", sections: [{ body: "ok" }, { body: "Wow!" }, {}] });
    expect(result).toMatchObject({
      success: false,
      issues: [
        { path: "title", message: 'title must not contain "!"' },
        { path: "sections[1].body", message: 'each sections body must not contain "!"' },
      ],
    });
  });

  it("puts the checks in the schema, so using it directly includes them", () => {
    expect(notes.schema.safeParse({ title: "Hi!", id: "a" }).success).toBe(false);
  });

  it("states the style before the schema, and marks prose fields in the schema", () => {
    const { instructions, jsonSchema, styles } = notes.getInfo();
    expect(styles).toEqual(["Calm English"]);
    expect(instructions).toContain(
      '## Writing style\n\nWrite every field marked `"prose": true` in the schema in this style:\n\nDon\'t use exclamation marks.\n\n## JSON Schema',
    );
    expect(jsonSchema).toMatchObject({ properties: { title: { prose: true }, id: { type: "string" } } });
    expect(jsonSchema).not.toMatchObject({ properties: { id: { prose: true } } });
  });

  it("leaves the writing style out of the instructions of a format without one", () => {
    expect(questions.getInfo().instructions).not.toContain("Writing style");
    expect(questions.getInfo().styles).toEqual([]);
  });

  it("lists each of several styles, and asks the AI to flag contradictions between them", () => {
    const short: Style = { name: "Short", instructions: "Use short words.", outputTypes: ["json"], check: () => [] };
    const combined = defineFormat({
      name: "combined",
      version: 1,
      description: "",
      outputType: "json",
      styles: [shouting, short],
      schema: z.object({ title: prose(z.string()) }),
    });
    expect(combined.getInfo().styles).toEqual(["Calm English", "Short"]);
    expect(combined.getInfo().instructions).toContain(
      "in all of these styles:\n\nDon't use exclamation marks.\n\nUse short words.\n\nIf any of these styles contradict each other, tell the human which rules conflict and how you resolved them.\n\n## JSON Schema",
    );
  });

  it("only asks the AI to flag contradictions when there's more than one style", () => {
    expect(notes.getInfo().instructions).not.toContain("contradict");
  });

  it("runs every style's checks", () => {
    const noQuestions: Style = {
      name: "No questions",
      instructions: "",
      outputTypes: ["json"],
      check: ({ text, label }) => (text.includes("?") ? [`${label} must not contain "?"`] : []),
    };
    const combined = defineFormat({
      name: "combined",
      version: 1,
      description: "",
      outputType: "json",
      styles: [shouting, noQuestions],
      schema: z.object({ title: prose(z.string()) }),
    });
    expect(combined.validateJson({ title: "What?!" })).toMatchObject({
      issues: [{ message: 'title must not contain "!"' }, { message: 'title must not contain "?"' }],
    });
  });

  it("rejects a style that doesn't work with the format's output type", () => {
    expect(() =>
      defineFormat({
        name: "bad",
        version: 1,
        description: "",
        outputType: "plaintext",
        styles: [shouting],
        schema: z.object({ title: prose(z.string()) }),
        render: (data) => data.title,
      }),
    ).toThrow('Format "bad" has outputType "plaintext", but the style "Calm English" only works with json');
  });

  describe("in a format whose output allows Markdown", () => {
    const linksNeeded: Style = {
      name: "Linked",
      instructions: "Link to sources.",
      outputTypes: ["markdown"],
      requiresFormatting: ["link"],
      check: () => [],
    };
    const markdownFormat = (styles: Style[], title: z.ZodString) =>
      defineFormat({
        name: "page",
        version: 1,
        description: "",
        outputType: "markdown",
        styles,
        schema: z.object({ title }),
        render: (data, m) => m.toMarkup(m.paragraph(m.inlineMarkdown(data.title))),
      });

    it("requires each prose field to allow inline Markdown", () => {
      expect(() => markdownFormat([linksNeeded], prose(z.string()))).toThrow(
        'Format "page" has outputType "markdown", but its prose field title doesn\'t allow inline Markdown. Wrap it in allowMarkdown().',
      );
    });

    it("requires each prose field to allow the formatting its styles need", () => {
      expect(() => markdownFormat([linksNeeded], prose(allowMarkdown(z.string(), "title", ["code"])))).toThrow(
        'Format "page" uses the style "Linked", which needs link formatting, but its prose field title doesn\'t allow it',
      );
    });

    it("validates the Markdown, and marks what's allowed in the JSON Schema", () => {
      const page = markdownFormat(
        [linksNeeded],
        prose(allowMarkdown(z.string(), "title", ["link"])).describe("A title."),
      );
      expect(page.getInfo().jsonSchema).toMatchObject({
        properties: { title: { prose: true, formatting: ["link"], description: "A title." } },
      });
      expect(page.validateJson({ title: "See [the docs](https://example.com)" }).success).toBe(true);
      expect(page.validateJson({ title: "A **bold** title" })).toMatchObject({
        issues: [{ path: "title", message: "title must not use strong formatting (allowed: link)" }],
      });
    });

    it("keeps both marks in either order", () => {
      const inner = prose(allowMarkdown(z.string(), "title", ["link"]));
      const outer = allowMarkdown(prose(z.string()), "title", ["link"]);
      for (const title of [inner, outer]) {
        expect(z.globalRegistry.get(title)).toMatchObject({ prose: true, formatting: ["link"] });
      }
    });
  });

  it("rejects the same style twice", () => {
    expect(() =>
      defineFormat({
        name: "bad",
        version: 1,
        description: "",
        outputType: "json",
        styles: [shouting, shouting],
        schema: z.object({ title: prose(z.string()) }),
      }),
    ).toThrow('Format "bad" has the style "Calm English" more than once');
  });

  it("requires a prose field when there are styles", () => {
    expect(() =>
      defineFormat({
        name: "bad",
        version: 1,
        description: "",
        outputType: "json",
        styles: [shouting],
        schema: z.object({}),
      }),
    ).toThrow('Format "bad" has styles, but no fields marked with prose()');
  });

  it("requires a style when there's a prose field", () => {
    expect(() =>
      defineFormat({
        name: "bad",
        version: 1,
        description: "",
        outputType: "json",
        schema: z.object({ title: prose(z.string()) }),
      }),
    ).toThrow('Format "bad" marks fields with prose(), but has no styles');
  });

  it("rejects a prose field inside a union, whose path depends on the data", () => {
    expect(() =>
      defineFormat({
        name: "bad",
        version: 1,
        description: "",
        outputType: "json",
        styles: [shouting],
        schema: z.object({ items: z.array(z.union([prose(z.string()), z.number()])) }),
      }),
    ).toThrow("A prose() field at items[*] is inside a union");
  });

  it("rejects a union whose options have prose at different paths", () => {
    expect(() =>
      defineFormat({
        name: "bad",
        version: 1,
        description: "",
        outputType: "json",
        styles: [shouting],
        schema: z.discriminatedUnion("kind", [
          z.object({ kind: z.literal("a"), title: prose(z.string()) }),
          z.object({ kind: z.literal("b"), body: prose(z.string()) }),
        ]),
      }),
    ).toThrow("A prose() field at the root is inside a union");
  });

  describe("a union whose options have prose at the same paths", () => {
    const format = defineFormat({
      name: "notes",
      version: 1,
      description: "",
      outputType: "json",
      styles: [shouting],
      schema: z.object({
        notes: z.array(
          z.discriminatedUnion("kind", [
            z.object({ kind: z.literal("tip"), text: prose(z.string()) }),
            z.object({ kind: z.literal("warning"), text: prose(z.string()), severity: z.number() }),
          ]),
        ),
      }),
    });

    it("checks the prose in every option, once", () => {
      const result = format.validateJson({
        notes: [
          { kind: "tip", text: "Fine" },
          { kind: "warning", text: "Stop!", severity: 2 },
        ],
      });
      expect(result).toMatchObject({ success: false });
      expect(result.success ? [] : result.issues).toEqual([
        { path: "notes[1].text", message: 'each notes text must not contain "!"' },
      ]);
    });

    it("rejects an option whose prose doesn't allow inline Markdown, in a Markdown format", () => {
      expect(() =>
        defineFormat({
          name: "bad",
          version: 1,
          description: "",
          outputType: "markdown",
          render: () => "",
          styles: [{ ...shouting, outputTypes: ["markdown"] }],
          schema: z.discriminatedUnion("kind", [
            z.object({ kind: z.literal("a"), text: prose(allowMarkdown(z.string(), "text", ["code"])) }),
            z.object({ kind: z.literal("b"), text: prose(z.string()) }),
          ]),
        }),
      ).toThrow("its prose field text doesn't allow inline Markdown");
    });
  });
});
