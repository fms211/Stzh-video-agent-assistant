// 与 server/attachment-service.js 的文件个数、单文件和任务总量限制一致。
const MIB = 1024 * 1024;
const supported = new Set([
  "application/pdf", "text/csv", "application/csv",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
]);

export function addAttachments(existing: File[], incoming: File[]) {
  const files = [...existing];
  const errors: string[] = [];
  let total = existing.reduce((sum, file) => sum + file.size, 0);
  for (const file of incoming) {
    const mime = file.type.toLowerCase();
    let reason = "";
    if (!file.size) reason = "文件为空，请重新选择";
    else if (files.length >= 5) reason = "每次最多添加 5 个文件";
    else if (file.size > 20*MIB) reason = "单个文件不能超过 20 MB";
    else if (total + file.size > 50*MIB) reason = "附件总量不能超过 50 MB";
    else if (!mime.startsWith("image/") && !supported.has(mime)) reason = "请选择图片、PDF、Word、Excel 或 CSV 文件";
    if (reason) errors.push(file.name+" · "+reason);
    else { files.push(file); total+=file.size; }
  }
  return { files, errors };
}

export type SubmissionReceipt = { id: string; prompt: string; accepted: boolean };
