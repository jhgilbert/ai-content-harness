import type { ContentBuilder } from "../../content-builder.ts";
import type { JiraCardDescription } from "./schema.ts";

export function render(data: JiraCardDescription, m: ContentBuilder<"markdown">): string {
  const { role, goal, benefit } = data.userStory;

  return m.toMarkup(
    m.document(
      m.paragraph(m.strong(m.inlineMarkdown(data.summary))),
      m.paragraph(
        "As a ",
        m.inlineMarkdown(role),
        ", I want to ",
        m.inlineMarkdown(goal),
        ", so that I can ",
        m.inlineMarkdown(benefit),
        ".",
      ),
      m.heading(3, "Acceptance criteria"),
      m.bulletList(data.acceptanceCriteria.map(m.inlineMarkdown)),
      data.openQuestions.length > 0 && [
        m.heading(3, "Open questions"),
        m.bulletList(data.openQuestions.map(m.inlineMarkdown)),
      ],
      data.aiContext !== undefined && [m.heading(3, "AI context"), m.fence("", data.aiContext)],
    ),
  );
}
