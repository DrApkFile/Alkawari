import type { Rule } from "eslint";

export const noComments: Rule.RuleModule = {
  meta: {
    type: "suggestion",
    docs: { description: "Disallow every comment; rename or split code instead." },
    messages: { comment: "Comments are not allowed. Rename or split the code instead." },
    schema: [],
  },
  create(context) {
    return {
      Program() {
        for (const comment of context.sourceCode.getAllComments()) {
          context.report({ loc: comment.loc ?? { line: 1, column: 0 }, messageId: "comment" });
        }
      },
    };
  },
};
