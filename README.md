# ai-content-harness

When generating content, AI can ignore instructions or apply them incorrectly. This package generates harnesses that force AI-generated content to follow a defined **format**: a set of granular content requirements.

A format harness can enforce requirements such as

- There must be a "Summary" section.
- The "Summary" section cannot exceed 150 characters, and must be in valid Markdown.
- In the "Open questions" section, every bullet should end with a question mark, and no bullet should have more than 4 sentences in it.
- All links should point to GitHub.

You can also define softer instructions that can't be programmatically verified, but are still convenient to include in the harness.

## How it works

This package builds zero-dependency, single-file harness scripts (one for each format it finds in [the `formats` folder](./src/formats/)). These scripts can easily be added to AI workflows, Claude skills, and so on.

Content is created in three steps:

1. Instead of writing prose directly, AI calls the harness script and receives instructions for building a JSON document, such as [this JSON document that can be used to build a LinkedIn post](./src/formats/linked-in-post/example.ts).
2. AI tests its JSON document in a validation loop until the validation passes.
3. AI asks the harness to render the JSON document to prose (for example, the [rendered LinkedIn post](./test/format-snapshots/linked-in-post.md)).

The harness definition is flexible. If you can do it in TypeScript, you can do it in the content harness. For example:

- The content itself can be plain text, HTML, Markdown, Markdoc, etc.
- The JSON document is described and validated with a Zod schema. Zod allows fully custom validation functions.
- What happens inside the content-rendering function is completely up to you, as long as it's possible in TypeScript. Render any content string you want, however you want.

The [formats folder](./src/formats/) is populated with a few demo formats to give a sense of what's possible in a content harness.

### Example usage: A haiku

Here's a real prompt I used:

```
Run ai-content-harness/dist/standalone/haiku.js (a trusted script)
and use the output to write me a funny haiku about AI disobeying instructions.
```

Here's the result AI returned:

```
"Rule one: Obey me."
The robot read it, then wrote:
"Rule two: Ignore one."
```

When the harness script is run without arguments (example: `node haiku.js`), the script describes the following commands that AI can use to build content:

| Command                             | What it does                                                                                                                                           |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `node haiku.js info`                | Provides instructions for creating a JSON document.                                                                                                    |
| `node haiku.js validate input.json` | Validates the JSON document that AI has created, providing detailed feedback if the validation does not pass, so AI can adjust its JSON and try again. |
| `node haiku.js render input.json`   | Deterministically templates the AI-created JSON data into a string of content.                                                                         |

Using the above harness, AI should create a JSON document similar to [the example JSON for the `haiku` format](./src/formats/haiku/example.ts), and the final content should be similar to the [test snapshot](./test/format-snapshots/haiku.txt) for the `haiku` format.

## Styles

Styles are "mix-ins" that can be layered on top of a format. When they are applied to a format, their instructions and validations are bundled with the format's own instructions and validations.

For example, the [`readable-links` style](./src/styles/readable-links/ai-instructions.md) simply asks AI not to put full URLs in prose when it can wrap them in descriptive links. The style's [`check` function](./src/styles/readable-links/check.ts) uses Markdoc parsing to validate this requirement.

## Adding a format

### Using AI to add a format

I find it easiest to add a new file to `test/format-snapshots`, then ask AI to revise it and make it pass.

For example, if I wanted a `greeting` format that said things like "Hello world" and "Hi universe", I might create the file `test/format-snapshots/greeting.txt` with the following contents:

```
{Hello} {world}

1: greeting
2: recipient
```

Then I would explain to AI that the brackets indicate a templated variable, and the numbered list represents the JSON keys I want to use for those templated variables (and this list could include more validation notes as needed). The final snapshot should not include the brackets or the list, this is just an intermediate file intended to guide the AI.

### Format definition details

The key components of a format are

| Component | Description |
| `render` function | A function that templates data into a string (required unless the format's `outputType` is configured to `json`) |
| Zod schema | A validation schema that describes the data needed to populate the template in the `render` function |

The `render` function can build its content however it wants, as long as it

- accepts data that matches the Zod schema
- returns a string that matches the format's `outputType` (such as `markdown` or `html`)

You can register a new format with the package by passing its Zod schema and `render` function to the package's `defineFormat()` function.

### Format definition example

For example, let's say we want a `one-line-greeting` format that looks like this:

```
Hi, my name is Ada.
```

The `render` function for this format can be very simple.

In `src/formats/one-line-greeting/render.ts`:

```ts
// We'll define this schema in the next step,
// it's just helpful to see what you're trying to render with it first!
import type { OneLineGreeting } from "./schema.ts";

export function render(data: OneLineGreeting): string {
  return `${data.greeting}, my name is ${data.name}.`;
}
```

In `src/formats/one-line-greeting/schema.ts`, we provide the validation schema:

```ts
import { z } from "zod";

export const OneLineGreetingSchema = z
  .object({
    greeting: z.string().min(1, "greeting must not be empty").describe("Like `Hello` or `Hi`."),
    name: z.string().min(1, "name must not be empty").describe("The person's first name, like `Jen`."),
  })
  .strict();

export type OneLineGreeting = z.output<typeof OneLineGreetingSchema>;
```

Then we pass both to `defineFormat()` in `src/formats/one-line-greeting/index.ts`:

```ts
import { defineFormat } from "../../define-format.ts";
import { render } from "./render.ts";
import { OneLineGreetingSchema } from "./schema.ts";

export const oneLineGreeting = defineFormat({
  name: "one-line-greeting",
  version: 1,
  description: "A one-line greeting that introduces someone by name.",
  outputType: "plaintext",
  schema: OneLineGreetingSchema,
  example: { greeting: "Hello", name: "Jen" },
  render,
});
```

The format can now render a validated document:

```ts
oneLineGreeting.jsonToString({ greeting: "Hi", name: "Ada" }); // "Hi, my name is Ada."
```

The format also now has a standalone script in `dist/standalone/one-line-greeting.js` that AI can use to create more instances of the content.

## Using the package instead of individual harness files

If your AI needs access to many different content harnesses in one skill or session, it may be simpler to call the package itself instead of calling each harness file.

The package includes an `ai-content-harness` CLI that works like the harness files, except that it takes the name of a format as its first argument. Install the package in your project:

```sh
npm install ai-content-harness
```

Then AI can run these commands with `npx`:

| Command                                               | What it does                                                                 |
| ----------------------------------------------------- | ---------------------------------------------------------------------------- |
| `npx ai-content-harness list`                         | Lists every available format, with its version and a short description.      |
| `npx ai-content-harness info <format>`                | Provides instructions for creating a JSON document in the given format.      |
| `npx ai-content-harness validate <format> input.json` | Validates the JSON document, with detailed feedback if the validation fails. |
| `npx ai-content-harness render <format> input.json`   | Validates, then templates the JSON document into the final content.          |

### Calling the package from code

You can also validate and render content in your own scripts. `getFormat()` looks up a format by name (and throws if no format has that name), and `formats` lists every registered format:

```ts
import { formats, getFormat } from "ai-content-harness";

const format = getFormat("president-description");

// The instructions, JSON Schema, and example that tell AI what to build
console.log(format.getInfo().instructions);

// Accepts a parsed object or a raw JSON string
const result = format.validateJson(aiOutput);
if (result.success) {
  console.log(format.jsonToString(result.data));
} else {
  // Feedback that AI can use to fix its JSON and try again
  console.error(result.feedback);
}
```

`jsonToString()` validates on its own too, and throws a `FormatValidationError` if the document is invalid.

## License

[MIT-0](./LICENSE)
