import type { CreativeContext, CreativeWorkspaceMode } from "./appearance-types";

// 在已登录身份的一次页面会话内保留返回位置。切换身份时整个对象随工作区重建。
type ViewSnapshot = {
  studio?: { context: CreativeContext; lastInsertedRevision: number; mode: CreativeWorkspaceMode };
  gallery?: { category: "all" | "image" | "video"; top: number; item?: string };
  files?: File[];
  selection?: { start: number; end: number };
};

export class WorkspaceView {
  private snapshot: ViewSnapshot = {};

  readonly owner: string;

  constructor(owner: string) {
    this.owner = owner;
  }

  get saved(): Readonly<ViewSnapshot> {
    return this.snapshot;
  }

  remember(update: Partial<ViewSnapshot>) {
    this.snapshot = { ...this.snapshot, ...update };
  }
}
