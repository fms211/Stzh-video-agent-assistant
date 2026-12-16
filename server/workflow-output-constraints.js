"use strict";

// Only explicit character limits from the user's saved inputs are enforced.
function workflowCharacterLimit(input) {
  const limits = [];
  for (const value of Object.values(input || {})) {
    if (typeof value !== "string") continue;
    for (const pattern of [/(?:不超过|至多|最多|控制在|限制(?:为|在)?)\s*(\d{1,6})\s*(?:个)?(?:字符|字)/gu, /(\d{1,6})\s*(?:字符|字)(?:以内|之内|以下)/gu]) {
      for (const match of value.matchAll(pattern)) if (Number(match[1]) > 0) limits.push(Number(match[1]));
    }
  }
  return limits.length ? Math.min(...limits) : null;
}
function workflowLengthInstruction(input) {
  const limit = workflowCharacterLimit(input);
  if (limit === null) return "";
  const lines = limit < 30 ? 1 : 3, lineLimit = Math.max(1, Math.floor(limit / lines) - 4);
  return `本次工作流每步最终回答最多${limit}个可见正文字符，标点和英文计入，空白及Markdown排版标记不计入。严格格式：最多${lines}条中文短要点，每条最多${lineLimit}字符；只给当前步骤核心结论。禁止标题、表格、代码块、英文提示词示例和重复解释约束。字数要求优先于模板展开和双语要求，可以只用中文；资料不足用一条短句说明。不要补满模板，也不要复述前序内容。`;
}
function workflowOutputCharacterCount(text) {
  const visible = text.replace(/^(?:\s*```[^\n]*|\s*~~~[^\n]*)$/gm, "")
    .replace(/^\s*(?:#{1,6}\s+|>\s*|[-*+]\s+|\d+[.)]\s+)/gm, "")
    .replace(/!?\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/\*\*|__|~~|`/g, "");
  return [...visible.replace(/\s/gu, "")].length;
}
function assertWorkflowOutputLength(text, input) {
  const limit = workflowCharacterLimit(input);
  const actual = workflowOutputCharacterCount(text);
  if (limit !== null && actual > limit) {
    throw Object.assign(new Error(`模型回复为${actual}字，超过用户要求的${limit}字上限，本步骤未通过；已完成步骤保留，不会自动重试。可调整要求后新建运行。`), { status: 502, code: "WORKFLOW_OUTPUT_CONSTRAINT_FAILED" });
  }
}
module.exports = { workflowCharacterLimit, workflowLengthInstruction, workflowOutputCharacterCount, assertWorkflowOutputLength };
