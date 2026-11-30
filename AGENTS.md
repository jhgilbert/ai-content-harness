# Working on ai-content-harness

Each format in `src/formats/` is a Zod schema plus a renderer. AI writes a JSON document, validates it against the schema, and the renderer turns the valid document into the final content. `npm run build` bundles each format into a standalone script in `dist/standalone/`.

## Commands

```sh
npm test                 # vitest
npm run typecheck
npm run build            # clears and emits dist/, including dist/standalone/
npm run versions:record  # mark the current format versions as released
npm run syllables:generate  # regenerate the haiku's syllable count overrides
npm run cli -- list      # run the CLI from source (Node >= 22.18)
npx prettier --check .   # formatting
```

Before you finish a change, run `npm test`, `npm run typecheck`, and `npx prettier --check` on the files you changed.

## Format API

Each format, such as [president-description](./src/formats/president-description/), is built with `defineFormat()` and has these functions:

- `getInfo()` describes the JSON document the AI should build. For example, the document for describing a president includes the president's date of birth.
- `validateJson(input)` validates the JSON object that the AI created.
- `jsonToString(input)` validates, then renders to the final format (for example Markdown). A format whose `outputType` is `json` can omit `render`, and then emits pretty-printed JSON.

## Format guidelines

When possible, a format should avoid prose in the JSON, instead templating smaller pieces of data (such as names, dates, and so on) into deterministic strings. For example, if the user's desired template contains "He was born in 1961", make sure the user intends for this sentence to always appear in the content, in which case it could be templated from just the year `1961` in the JSON for better control over the final result.

Sometimes, prose is expected. For example, in a format for a Jira card description, a short run of prose in an `issueSummary` JSON entry would make sense. Similarly, for a bulleted list, each bullet might contain freeform prose. When prose is allowed in JSON, add a logical length limit or ask the user what the length limit should be. It would not make sense for an `issueSummary` to be 10000 characters long, for example. A bullet should probably not be ten sentences long either. Err on the side of enforcing brevity.

For `plaintext`, `markdown`, `markdoc`, and `html` content, it's preferred to use the content builder in `content-builder.ts` for templating, rather than string concatenation or a templating language like Liquid. Plaintext should of course only use components like `paragraph`, since formatted items such as links should not appear in plaintext.

For `markdown` and `markdoc` output, `render(data, m)` receives the builder for that mode as `m`, so write `m.paragraph(...)`, `m.table(...)`, and so on. In `markdown` mode, `m.table` makes a pipe table, and Markdoc-only builders like `m.tag` are type errors and throw. If a format needs tags, such as `{% table %}`, its `outputType` should be `markdoc`.

In `html` mode, `m.toMarkup` renders the document as HTML with Markdoc. Built-in nodes and `m.table` need nothing extra. A custom tag must be declared in `defineFormat({ tags })` as a [Markdoc tag schema](https://markdoc.dev/docs/tags#create-a-custom-tag), such as `{ note: { render: "aside" } }`. `m.tag` only takes declared names, and `m.toMarkup` throws on an undeclared tag or an invalid attribute. A renderer in its own file can type `m` as `ContentBuilder<"html", typeof tags>`.

## Writing styles

A style is a writing standard that more than one format can use, like Simplified Technical English in [`src/styles/simplified-technical-english`](./src/styles/simplified-technical-english/). A format can combine styles, so keep each style to one concern, like [`readable-links`](./src/styles/readable-links/), which only covers links. Each style lives in its own folder, with one file per piece:

```
src/styles/<name>/
  ai-instructions.md  # names the standard, then lists its rules, including ones that can't be checked
  check.ts            # check({ text, label, outputType }), which returns a message for each rule the text breaks
  index.ts            # connects the pieces into a `Style`
```

Write each message from `check` so it starts with `label` and tells the AI what to change.

`index.ts` reads the instructions with `readText(new URL("./ai-instructions.md", import.meta.url))`. Use exactly that form: the standalone build inlines the file's contents in its place, and fails on any other form.

To apply styles, pass them to `defineFormat({ styles: [simplifiedTechnicalEnglish, readableLinks] })`, and wrap each prose field in `prose()`, like `prose(z.string().min(1))`. Fields that aren't prose, such as names, IDs, or versions, stay unmarked, so the styles don't reject them. The styles then:

- add a "Writing style" section to `getInfo().instructions`, with each style's instructions. With more than one style, the section also tells the AI to flag any rules that contradict each other.
- mark each prose field with `"prose": true` in the JSON Schema
- run each style's `check` on each prose field, as part of `format.schema`

Each style lists the output types it makes sense for in `outputTypes`. For example, `readableLinks` leaves out `plaintext` and `json`, which can't hold links. In a `markdown`, `markdoc`, or `html` format, every prose field must also allow inline Markdown, so wrap it in `allowMarkdown()` from [`src/utils/inline-markdown.ts`](./src/utils/inline-markdown.ts), like `prose(allowMarkdown(z.string(), "summary", ["code", "link"]))`. Allow at least code and links, unless the content can't use them. A style that depends on formatting lists it in `requiresFormatting`, like `["link"]` for `readableLinks`.

`defineFormat()` throws if a format:

- uses a style that doesn't list its `outputType`
- has a prose field that doesn't allow inline Markdown, in a Markdown, Markdoc, or HTML format
- has a prose field that doesn't allow the formatting a style requires
- has styles but no prose fields, or prose fields but no styles
- has the same style twice
- has a prose field inside a record or similar schema, or inside a union whose options have prose at different paths, since its path would depend on the data. Mark prose only inside objects, arrays, wrappers like `.optional()`, and unions whose options all have it at the same paths, like a `reason` field that every option of a discriminated union shares.

Guidance for a single format, such as the haiku's choice of punctuation, belongs in that format's `.describe()`, not in a style.

## Adding or changing a format

Each format lives in its own folder, with one file per role:

```
src/formats/<name>/
  schema.ts   # the Zod schema, plus input/output types
  example.ts  # a valid sample document (optional)
  render.ts   # templates validated data to the final string (optional for JSON output)
  index.ts    # rolls the pieces up with defineFormat()
```

1. Write the target output first, in `test/format-snapshots/<name>.<ext>`. The extension depends on the format's `outputType`: `.txt` for `plaintext`, `.md` for `markdown`, `.html` for `html`, `.mdoc` for `markdoc`, and `.json` for `json`. Snapshots are the spec: change the code to match the snapshot, not the other way around. Run `npm test` and confirm that the test fails before you implement.
2. Create the folder and files above. Pass `version: 1` and an `outputType` (one of `plaintext`, `markdown`, `html`, `markdoc`, or `json`) to `defineFormat()`. `render` is required unless `outputType` is `json`. The folder name must match the format `name`.
3. Register the format in `src/formats/index.ts`.
4. `npm test` checks that every registered example validates and renders to its snapshot. Run `npm test -- -u` only when the user has approved the new rendered output.

Don't run Prettier on `test/format-snapshots/`. Snapshots must match the renderer's output exactly, so `.prettierignore` excludes them.

### Schema guidelines

- Name Zod schema constants with a `Schema` suffix, like `PersonSchema`, not `person`.
- Give every check a custom message. The message is the feedback the AI reads when it retries.
- Use `.describe()` for intent, including rules Zod can't express in JSON Schema (`.refine()` checks don't appear there).
- In a field that allows inline Markdown, check what the reader sees, not the Markdown syntax. Measure length with `visibleText()`, and check punctuation with `.refine(visibleTextMatches(/\?$/), ...)` instead of `.regex()`, so the `)` that ends a link can't decide the rule. Both are in [`src/utils/inline-markdown.ts`](./src/utils/inline-markdown.ts).

## Standalone scripts

`npm run build` bundles each format into `dist/standalone/<name>.js`. Each file has no dependencies and runs with Node 22.18 or newer. The file name never includes the version, so links to it don't break. The version is on the `// Version:` line of the comment at the top, which `standaloneUsage()` in `src/standalone.ts` generates.

The scripts in `dist/standalone/` are committed. After any change that affects a bundle, run `npm run build` and include the rebuilt scripts. `npm test` fails if a committed script is stale, or if a script exists for a format that's no longer registered.

Each script ends with the license of every package bundled in it. Data generated from a package at build time, like the haiku's [`cmu-syllable-count-overrides.ts`](./src/formats/haiku/cmu-syllable-count-overrides.ts) from the CMU Pronouncing Dictionary, doesn't bundle the package, so list the generated file in `GENERATED_DATA` in `scripts/standalone.ts` to carry its licenses.

## Versions

`format-versions.lock.json` records a hash of each released version's script. If anything changes what a released version's script contains, `npm test` and `npm run build` fail until you bump `version` in the format's `index.ts`. That includes the schema, the renderer, the example, the description, shared code, and dependencies.

A format that isn't in the lock, or whose version is newer than its entry, is unreleased, so you can change it freely. `npm publish` runs `npm run versions:record` to mark the current versions as released, and the updated lock file must then be committed. Don't delete a lock entry to avoid a version bump unless the user confirms that nobody has used that version.
