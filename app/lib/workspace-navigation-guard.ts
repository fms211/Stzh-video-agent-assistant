import type { WorkspacePage } from "@/app/components/NavigationBar";

export type WorkspaceNavigationRequest = { page: WorkspacePage; taskId?: string; conversationId?: string };
export type WorkspaceNavigationIntent = WorkspaceNavigationRequest & { owner: string };
type Snapshot = Readonly<{ owner: string; dirty: boolean; pending: WorkspaceNavigationIntent | null }>;

/** Only confirmed navigation returns an intent; callers commit its focus changes together. */
export function createWorkspaceNavigationGuard(owner: string) {
  let snapshot: Snapshot = Object.freeze({ owner, dirty: false, pending: null });
  let active = true;
  const listeners = new Set<() => void>();
  const publish = (dirty: boolean, pending: WorkspaceNavigationIntent | null) => {
    if (!active || (snapshot.dirty === dirty && snapshot.pending === pending)) return;
    snapshot = Object.freeze({ owner, dirty, pending });
    listeners.forEach(listener => listener());
  };
  return {
    getSnapshot: () => snapshot,
    subscribe: (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; },
    isActive: () => active,
    activate: () => { active = true; },
    reportDirty: (dirty: boolean) => publish(dirty, dirty ? snapshot.pending : null),
    request: (request: WorkspaceNavigationRequest): WorkspaceNavigationIntent | null => {
      if (!active) return null;
      const intent = Object.freeze({ ...request, owner });
      if (snapshot.dirty) { publish(true, intent); return null; }
      return intent;
    },
    continueEditing: () => publish(snapshot.dirty, null),
    discardAndNavigate: (): WorkspaceNavigationIntent | null => {
      if (!active || !snapshot.pending) return null;
      const intent = snapshot.pending;
      publish(false, null);
      return intent;
    },
    dispose: () => { active = false; listeners.clear(); },
  };
}
