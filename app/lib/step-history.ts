export type PhaseRecord = {
  label: string;
  source: string;
  started: number;
  elapsed?: number;
};

export type StepHistory = {
  rows: PhaseRecord[];
  state: "working" | "complete" | "failed" | "interrupted";
};

// 以实际请求边界及服务上报的阶段为准。轮询得到相同名称时保持已有的起点。
export function appendPhase(previous: StepHistory | undefined, label: string, source: string, now: number): StepHistory {
  const last = previous?.rows.at(-1);
  if (previous && (previous.state !== "working" || (last?.label === label && last.source === source))) return previous;
  const rows = previous?.rows.slice(-39) ?? [];
  if (last) rows[rows.length - 1] = { ...last, elapsed: Math.max(0, now - last.started) };
  rows.push({ label, source, started: now });
  return { state: "working", rows };
}

export function finishPhases(previous: StepHistory, state: Exclude<StepHistory["state"], "working">, now: number): StepHistory {
  if (previous.state !== "working") return previous;
  return { state, rows: previous.rows.map(row => row.elapsed === undefined
    ? { ...row, elapsed: Math.max(0, now - row.started) } : row) };
}

export function elapsedLabel(ms: number): string {
  if (ms < 1000) return Math.round(ms)+" ms";
  if (ms < 60000) return (ms/1000).toFixed(1)+" 秒";
  return Math.floor(ms/60000)+" 分 "+Math.floor((ms%60000)/1000)+" 秒";
}
