import { z } from "zod";
import { prose } from "../../style.ts";
import { allowMarkdown, visibleText, visibleTextMatches } from "../../utils/inline-markdown.ts";

/** Every prose field allows links, so the readable links style can always ask for one. */
const withLinks = (schema: z.ZodString, label: string) => allowMarkdown(schema, label, ["code", "link"]);

// Custom messages matter: they are the feedback Claude reads when it retries.
export const JiraCardDescriptionSchema = z
  .object({
    summary: prose(
      withLinks(
        z
          .string()
          // Measures what the reader sees, so a link's URL doesn't count toward the limit.
          .refine(
            (text) => visibleText(text).length >= 10,
            "summary must be at least 10 characters, not counting link URLs",
          )
          .refine(
            (text) => visibleText(text).length <= 80,
            "summary must be at most 80 characters, not counting link URLs",
          )
          .refine(visibleTextMatches(/[^.]$/), "summary must not end with a period"),
        "summary",
      ),
    ).describe(
      "One sentence stating the change from the user's point of view, of 10 to 80 characters, not counting link URLs.",
    ),
    userStory: z
      .object({
        role: prose(withLinks(z.string().min(1), "userStory.role")).describe(
          "Who benefits, e.g. `workspace admin`. No leading article.",
        ),
        goal: prose(withLinks(z.string().min(1), "userStory.goal")).describe(
          "What they want to do, starting with a verb.",
        ),
        benefit: prose(withLinks(z.string().min(1), "userStory.benefit")).describe(
          "Why it matters to them, starting with a verb.",
        ),
      })
      .describe(
        "Rendered as: As a <role>, I want to <goal>, so that I can <benefit>. Inline Markdown code and links are allowed.",
      ),
    acceptanceCriteria: z
      .array(
        prose(
          withLinks(
            z
              .string()
              .refine(
                visibleTextMatches(/^Given .+, when .+, then .+\.$/),
                "each acceptance criterion must follow `Given ..., when ..., then ....`",
              ),
            "each acceptance criterion",
          ),
        ),
      )
      .min(1, "include at least 1 acceptance criterion")
      .max(6, "include at most 6 acceptance criteria")
      .describe(
        "Testable outcomes, each following `Given ..., when ..., then ....`. Inline Markdown code and links are allowed.",
      ),
    openQuestions: z
      .array(
        prose(
          withLinks(
            z.string().refine(visibleTextMatches(/\?$/), "each open question must end with `?`"),
            "each open question",
          ),
        ),
      )
      .max(4, "include at most 4 open questions")
      .default([])
      .describe(
        "Unresolved questions for the team. Inline Markdown code and links are allowed. Omit if there are none.",
      ),
    // Not prose: it's for the next AI agent, so no length limit or style applies.
    aiContext: z
      .string()
      .min(1, "aiContext must not be empty. Omit it instead.")
      .optional()
      .describe(
        "Context for the next AI agent that works on this card: anything helpful you found while investigating the issue and writing this description, like relevant files, APIs, existing code to reuse, or approaches you ruled out. Any length and format. Rendered verbatim in a code block. Omit if there is nothing to add.",
      ),
  })
  .strict();

/** What Claude writes. */
export type JiraCardDescriptionInput = z.input<typeof JiraCardDescriptionSchema>;
/** What the renderer receives, after defaults are applied. */
export type JiraCardDescription = z.output<typeof JiraCardDescriptionSchema>;
