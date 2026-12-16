import type { ResearchRunSnapshot } from "./types";

type EntryStorage = Pick<Storage, "getItem" | "removeItem">;
type EntryReader = { getRun: (id: string) => Promise<ResearchRunSnapshot> };
export type ResearchEntryResult =
  | { state: "empty" | "cancelled" }
  | { state: "loaded"; entryId: string; snapshot: ResearchRunSnapshot }
  | { state: "failed"; entryId: string | null; message: string };

/** Reads an existing entry only; it never creates, starts, or cancels a run. */
export async function restoreResearchEntry(storage: EntryStorage, key: string, reader: EntryReader, current: () => boolean): Promise<ResearchEntryResult> {
  let entryId: string | null;
  try { entryId = storage.getItem(key); }
  catch { return current() ? { state: "failed", entryId: null, message: "无法读取本机研究入口，请重试或从研究历史重新打开。" } : { state: "cancelled" }; }
  if (!current()) return { state: "cancelled" };
  if (!entryId) return { state: "empty" };
  try {
    const snapshot = await reader.getRun(entryId);
    if (!current()) return { state: "cancelled" };
    if (snapshot.runId !== entryId) return { state: "failed", entryId, message: "研究记录与最近入口不一致，请从研究历史重新选择。" };
    return { state: "loaded", entryId, snapshot };
  } catch (error) {
    return current() ? { state: "failed", entryId, message: error instanceof Error ? error.message : "恢复研究任务失败" } : { state: "cancelled" };
  }
}

/** A different tab may have saved a newer entry while the failure was visible. */
export function forgetResearchEntry(storage: EntryStorage, key: string, expectedId: string): "cleared" | "changed" | "failed" {
  try {
    const saved = storage.getItem(key);
    if (saved !== null && saved !== expectedId) return "changed";
    if (saved === expectedId) storage.removeItem(key);
    return "cleared";
  } catch { return "failed"; }
}
