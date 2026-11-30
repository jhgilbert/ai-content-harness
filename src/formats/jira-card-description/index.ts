import { defineFormat } from "../../define-format.ts";
import { readableLinks } from "../../styles/readable-links/index.ts";
import { simplifiedTechnicalEnglish } from "../../styles/simplified-technical-english/index.ts";
import { example } from "./example.ts";
import { render } from "./render.ts";
import { JiraCardDescriptionSchema } from "./schema.ts";

export const jiraCardDescription = defineFormat({
  name: "jira-card-description",
  version: 2,
  description:
    "The description field of a Jira story card: a summary, a user story, acceptance criteria, open questions, and context for the next AI agent.",
  outputType: "markdown",
  schema: JiraCardDescriptionSchema,
  example,
  styles: [simplifiedTechnicalEnglish, readableLinks],
  render,
});

export type { JiraCardDescription, JiraCardDescriptionInput } from "./schema.ts";
