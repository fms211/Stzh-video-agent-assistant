"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import SplashScreen from "./SplashScreen";
import ChatFlow from "./ChatFlow";
import StatsDashboard from "./StatsDashboard";
import PageTransition from "./PageTransition";
import { usePreferences } from "@/app/hooks/usePreferences";
import GalleryPanel from "./GalleryPanel";
import TaskCenter from "./TaskCenter";
import ProductShell from "./ProductShell";
import EntryGateway from "./EntryGateway";
import WorkspaceAuthDialog from "./WorkspaceAuthDialog";
import CreativeStudio from "./CreativeStudio";
import CreativeWorkspace from "./CreativeWorkspace";
import ModelRoleCenter, { type ModelRoleCenterHandle } from "./ModelRoleCenter";
import { useAuth } from "./AuthProvider";
import { loadSessions } from "@/app/lib/sync";
import { dataOwnerFromUser, migrateLegacyWorkspaceData, ownerScope, workspaceDataKey } from "@/app/lib/data-owner";
import { getWallpaper } from "@/app/lib/wallpaper-store";
import { DEFAULT_WALLPAPER_APPEARANCE, type WallpaperAppearance, type WallpaperAsset } from "@/app/lib/appearance-types";
import { createHttpResearchRuntimeAdapter } from "@/app/lib/research-runtime/http-adapter";
import { creativeApi } from "@/app/lib/creative-agent-api";
import type { ResearchRuntimeAdapter } from "@/app/lib/research-runtime/adapter";
import { createHttpPluginCenterAdapter } from "@/app/lib/plugin-center/http-adapter";
import type { PluginCenterAdapter } from "@/app/lib/plugin-center/adapter";
import {
  ENTRY_SESSION_KEY,
  createInitialEntryState,
  reduceEntryState,
  serializeEntryState,
  type AuthView,
  type EntryEvent,
  type EntryState,
} from "@/app/lib/entry-flow";
import { WorkspaceView } from "@/app/lib/workspace-view";
import type { WorkspacePage } from "./NavigationBar";
import { migrateStartPage } from "@/app/lib/appearance-types";
import { createWorkspaceNavigationGuard, type WorkspaceNavigationIntent, type WorkspaceNavigationRequest } from "@/app/lib/workspace-navigation-guard";
import { ModalDialog } from "./ModalDialog";
import { LiquidMaterialBackdrop } from "./LiquidMaterialBackdrop";

const PAGE_LABELS: Record<WorkspacePage, string> = { studio: "创意工坊", modelCenter: "模型与角色", tasks: "任务中心", stats: "工作统计", gallery: "创作画廊" };

// 兼容存量 localStorage 的 chat/opc 和已移除页面的起始页值。
function migratePageFromPrefs(startPage: string): WorkspacePage {
  return migrateStartPage(startPage) as WorkspacePage;
}

export default function HomeClient() {
  const { prefs } = usePreferences();
  const { user, loading: authLoading } = useAuth();
  const [hydrated, setHydrated] = useState(false);
  const [entryState, setEntryState] = useState<EntryState>({
    phase: "splash",
    accessMode: null,
    authView: "login",
  });
  const [showWelcome, setShowWelcome] = useState(true);
  const [authPromptOpen, setAuthPromptOpen] = useState(false);
  const [page, setPage] = useState<WorkspacePage>(migratePageFromPrefs(prefs.startPage as string));
  const [taskFocus, setTaskFocus] = useState<{ id: string; owner: number; revision: number } | null>(null);
  const [conversationFocus, setConversationFocus] = useState<{ id: string; owner: number; revision: number } | null>(null);
  const [thinkingMode, setThinkingMode] = useState(false);
  const [resetKey, setResetKey] = useState(0);
  const [burstKey, setBurstKey] = useState(0);
  const submitPromptRef = useRef<((prompt: string) => void) | null>(null);
  const effectiveEntryState = entryState.accessMode === "authenticated" && !user
    ? reduceEntryState(entryState, { type: "RETURN_TO_GATEWAY", authenticated: false })
    : entryState;

  // ---- 研究运行工作台 HTTP Adapter（页面生命周期单例，owner-scoped）----
  // 规划 Task 7 Step 3：组件卸载只关订阅不停 Run；账号切换时 dispose 旧实例并按新 owner 重建。
  const researchOwner = dataOwnerFromUser(user);
  const researchOwnerKind = researchOwner.kind;
  const researchOwnerUserId = researchOwner.kind === "account" ? researchOwner.userId : null;
  const wallpaperOwnerScope = ownerScope(researchOwner);
  const navigationOwnerScope = researchOwnerUserId === null ? "guest" : `user:${researchOwnerUserId}`;
  const workspaceView = useMemo(() => new WorkspaceView(navigationOwnerScope), [navigationOwnerScope]);
  const navigationGuard = useMemo(() => createWorkspaceNavigationGuard(navigationOwnerScope), [navigationOwnerScope]);
  const navigation = useSyncExternalStore(navigationGuard.subscribe, navigationGuard.getSnapshot, navigationGuard.getSnapshot);
  useLayoutEffect(() => {
    navigationGuard.activate();
    return () => navigationGuard.dispose();
  }, [navigationGuard]);
  const commitNavigation = useCallback((intent: WorkspaceNavigationIntent) => {
    if (intent.owner !== navigationOwnerScope) return;
    if (intent.taskId && user) setTaskFocus({ id: intent.taskId, owner: user.id, revision: Date.now() });
    if (intent.conversationId && user) setConversationFocus({ id: intent.conversationId, owner: user.id, revision: Date.now() });
    setPage(intent.page);
  }, [navigationOwnerScope, user]);
  const requestNavigation = useCallback((request: WorkspaceNavigationRequest) => {
    if (request.page === page && !request.taskId && !request.conversationId) return;
    const intent = navigationGuard.request(request);
    if (intent) commitNavigation(intent);
  }, [page, navigationGuard, commitNavigation]);
  const modelCenterRef = useRef<ModelRoleCenterHandle | null>(null);
  const continueResearchEditing = useCallback(() => {
    if (!navigationGuard.isActive()) return;
    navigationGuard.continueEditing();
    if (modelCenterRef.current?.resumeUnsavedEditing()) return;
    requestAnimationFrame(() => {
      if (!navigationGuard.isActive()) return;
      const target = Array.from(document.querySelectorAll<HTMLElement>('[data-unsaved-navigation-focus]')).find(node => node.getClientRects().length)
        || document.querySelector<HTMLElement>('.model-center [role="tab"][aria-selected="true"]');
      target?.focus({ preventScroll: true });
    });
  }, [navigationGuard]);
  const wallpaperAppearanceKey = workspaceDataKey(researchOwner, "wallpaper-appearance");
  const researchAdapterRef = useRef<{ ownerKind: string; ownerUserId: number | null; adapter: ResearchRuntimeAdapter } | null>(null);
  const [ownedResearchAdapter, setOwnedResearchAdapter] = useState<{ owner: string; adapter: ResearchRuntimeAdapter } | null>(null);
  const researchAdapter = ownedResearchAdapter?.owner === wallpaperOwnerScope ? ownedResearchAdapter.adapter : null;
  const [ownedWallpaperAppearance, setOwnedWallpaperAppearance] = useState<{ key: string; value: WallpaperAppearance }>({ key: wallpaperAppearanceKey, value: DEFAULT_WALLPAPER_APPEARANCE });
  const wallpaperAppearance = ownedWallpaperAppearance.key === wallpaperAppearanceKey ? ownedWallpaperAppearance.value : DEFAULT_WALLPAPER_APPEARANCE;
  const [loadedWallpaperAsset, setWallpaperAsset] = useState<WallpaperAsset | null>(null);
  // Guard during render; effects run too late to prevent a previous account image flash.
  const wallpaperAsset = loadedWallpaperAsset?.ownerScope === wallpaperOwnerScope && loadedWallpaperAsset.id === wallpaperAppearance.assetId ? loadedWallpaperAsset : null;

  useEffect(() => {
    const current = researchAdapterRef.current;
    if (current && current.ownerKind === researchOwnerKind && current.ownerUserId === researchOwnerUserId) return;

    current?.adapter.dispose();
    const adapter = createHttpResearchRuntimeAdapter({ request: creativeApi });
    researchAdapterRef.current = { ownerKind: researchOwnerKind, ownerUserId: researchOwnerUserId, adapter };
    setOwnedResearchAdapter({ owner: wallpaperOwnerScope, adapter });
  }, [researchOwnerKind, researchOwnerUserId, wallpaperOwnerScope]);

  // 卸载时释放（页面生命周期结束）
  useEffect(() => {
    return () => {
      researchAdapterRef.current?.adapter.dispose();
      researchAdapterRef.current = null;
      pluginAdapterRef.current?.adapter.dispose();
      pluginAdapterRef.current = null;
    };
  }, []);

  // ---- 插件中心 HTTP Adapter（owner-scoped，与研究 Adapter 同生命周期模式）----
  const pluginAdapterRef = useRef<{ ownerKind: string; ownerUserId: number | null; adapter: PluginCenterAdapter } | null>(null);
  const [ownedPluginAdapter, setOwnedPluginAdapter] = useState<{ owner: string; adapter: PluginCenterAdapter } | null>(null);
  const pluginCenterAdapter = ownedPluginAdapter?.owner === wallpaperOwnerScope ? ownedPluginAdapter.adapter : null;

  useEffect(() => {
    const current = pluginAdapterRef.current;
    if (current && current.ownerKind === researchOwnerKind && current.ownerUserId === researchOwnerUserId) return;

    current?.adapter.dispose();
    const adapter = createHttpPluginCenterAdapter({ request: creativeApi });
    pluginAdapterRef.current = { ownerKind: researchOwnerKind, ownerUserId: researchOwnerUserId, adapter };
    setOwnedPluginAdapter({ owner: wallpaperOwnerScope, adapter });
  }, [researchOwnerKind, researchOwnerUserId, wallpaperOwnerScope]);

  useEffect(() => {
    if (!hydrated) return;
    try {
      const raw = localStorage.getItem(wallpaperAppearanceKey);
      setOwnedWallpaperAppearance({ key: wallpaperAppearanceKey, value: raw ? { ...DEFAULT_WALLPAPER_APPEARANCE, ...JSON.parse(raw) } : DEFAULT_WALLPAPER_APPEARANCE });
    } catch {
      setOwnedWallpaperAppearance({ key: wallpaperAppearanceKey, value: DEFAULT_WALLPAPER_APPEARANCE });
    }
  }, [hydrated, wallpaperAppearanceKey]);

  useEffect(() => {
    let cancelled = false;
    if (!hydrated || !wallpaperAppearance.assetId) {
      setWallpaperAsset(null);
      return;
    }
    setWallpaperAsset(null);
    void getWallpaper(wallpaperAppearance.assetId, wallpaperOwnerScope).then((asset) => {
      if (!cancelled) setWallpaperAsset(asset);
    }).catch(() => { if (!cancelled) setWallpaperAsset(null); });
    return () => { cancelled = true; };
  }, [hydrated, wallpaperAppearance.assetId, wallpaperOwnerScope]);

  const onWallpaperAppearanceChange = useCallback((next: WallpaperAppearance) => {
    localStorage.setItem(wallpaperAppearanceKey, JSON.stringify(next));
    setOwnedWallpaperAppearance({ key: wallpaperAppearanceKey, value: next });
  }, [wallpaperAppearanceKey]);

  useEffect(() => {
    if (authLoading || hydrated) return;
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      const owner = dataOwnerFromUser(user);
      migrateLegacyWorkspaceData(localStorage, owner);
      setEntryState(createInitialEntryState(sessionStorage.getItem(ENTRY_SESSION_KEY), Boolean(user)));
      setShowWelcome(loadSessions().length === 0);
      setHydrated(true);
    });
    return () => { cancelled = true; };
  }, [authLoading, hydrated, user]);

  useEffect(() => {
    if (!hydrated) return;
    sessionStorage.setItem(ENTRY_SESSION_KEY, serializeEntryState(effectiveEntryState));
  }, [effectiveEntryState, hydrated]);

  useEffect(() => {
    document.documentElement.dataset.reducedMotion = prefs.reducedMotion ? "true" : "false";
    document.documentElement.dataset.cursorTrail = "false";
    document.documentElement.dataset.particleEffects = prefs.particleEffects ? "true" : "false";
  }, [prefs.particleEffects, prefs.reducedMotion]);

  const sendEntryEvent = useCallback((event: EntryEvent) => {
    setEntryState((current) => reduceEntryState(current, event));
  }, []);

  const setAuthView = useCallback((view: AuthView) => {
    sendEntryEvent({ type: "SET_AUTH_VIEW", view });
  }, [sendEntryEvent]);

  const handleReset = useCallback(() => {
    setResetKey((key) => key + 1);
    setThinkingMode(false);
  }, []);

  const goHome = useCallback(() => {
    setAuthPromptOpen(false);
    sendEntryEvent({ type: "RETURN_TO_GATEWAY", authenticated: Boolean(user) });
  }, [sendEntryEvent, user]);

  const handleWelcomeStart = useCallback((prompt?: string) => {
    setShowWelcome(false);
    if (prompt && submitPromptRef.current) {
      requestAnimationFrame(() => submitPromptRef.current?.(prompt));
    }
  }, []);

  const handleAuthenticated = useCallback(() => {
    sendEntryEvent({ type: "ENTER_WORKSPACE" });
    setAuthPromptOpen(false);
  }, [sendEntryEvent]);

  const handleGuest = useCallback(() => {
    sendEntryEvent({ type: "ENTER_GUEST" });
    setAuthPromptOpen(false);
  }, [sendEntryEvent]);

  if (!hydrated) {
    return (
      <div className="product-shell product-shell--loading" aria-busy="true">
        <div className="loading-brand" role="status" aria-label="正在加载">
          <span className="loading-brand-core" aria-hidden="true" />
          <span className="loading-brand-text">正在同步天文台…</span>
        </div>
      </div>
    );
  }

  const workspaceMode = effectiveEntryState.accessMode || "guest";

  return (
    <ProductShell
      phase={effectiveEntryState.phase}
      onIntro={() => setEntryState(createInitialEntryState("splash", Boolean(user)))}
      accessMode={effectiveEntryState.accessMode}
      page={page}
      onPageChange={next => requestNavigation({ page: next })}
      onOpenTask={id => { if (user) requestNavigation({ page: "tasks", taskId: id }); }}
      onAuthOpen={() => { if (user) setAuthView("account"); setAuthPromptOpen(true); }}
      reducedMotion={prefs.reducedMotion}
      particleEffects={prefs.particleEffects}
      galaxySettings={prefs.galaxySettings}
      thinkingMode={thinkingMode}
      resetKey={resetKey}
      burstKey={burstKey}
      wallpaperAppearance={wallpaperAppearance}
      wallpaperAsset={wallpaperAsset}
      videoWallpaperActive={wallpaperAsset?.kind === "video"}
    >
      {effectiveEntryState.phase === "splash" && (
        <SplashScreen
          onEnter={() => sendEntryEvent({
            type: "SPLASH_COMPLETE",
            authenticated: Boolean(user),
          })}
        />
      )}

      {effectiveEntryState.phase === "gateway" && (
        <div className="entry-stage entry-stage--gateway">
          <EntryGateway
            authView={effectiveEntryState.authView}
            onAuthViewChange={setAuthView}
            onAuthenticated={handleAuthenticated}
            onGuest={handleGuest}
          />
        </div>
      )}

      {effectiveEntryState.phase === "workspace" && (
        <div className="workspace-wrapper">
          <PageTransition page={page}>
            <>
              <CreativeWorkspace
                key={navigationOwnerScope}
                viewState={workspaceView}
                onConversationReset={handleReset}
                accessMode={workspaceMode}
                onAuthRequired={() => setAuthPromptOpen(true)}
                onOpenModelCenter={() => requestNavigation({ page: "modelCenter" })}
                onUnsavedResearchPlanChange={navigationGuard.reportDirty}
                focusConversation={conversationFocus?.owner === user?.id ? conversationFocus : null}
                researchAdapter={researchAdapter}
                pluginCenterAdapter={pluginCenterAdapter}
                wallpaperAppearance={wallpaperAppearance}
                onWallpaperAppearanceChange={onWallpaperAppearanceChange}
              />
            </>
            <ModelRoleCenter accessMode={workspaceMode} ref={modelCenterRef} key={wallpaperOwnerScope} onAuthRequired={() => setAuthPromptOpen(true)} pluginCenterAdapter={pluginCenterAdapter} onUnsavedChange={navigationGuard.reportDirty} />
            <TaskCenter accessMode={workspaceMode} onAuthRequired={() => setAuthPromptOpen(true)} focusTask={taskFocus?.owner === user?.id ? taskFocus : null}
              onOpenConversation={id => { if (user) requestNavigation({ page: "studio", conversationId: id }); }} />
            <section className="opc-section"><div className="opc-section-divider" /><StatsDashboard /></section>
            <section className="opc-section">
              <div className="opc-section-divider" />
              <h2 className="opc-section-title page-title"><span className="page-title__shiny">创作画廊</span></h2>
              <p className="opc-section-sub">浏览已生成的视频和图片。点击图片可放大预览。</p>
              <GalleryPanel viewState={workspaceView} />
            </section>
          </PageTransition>

          {navigation.pending && <ModalDialog className="rworkbench-exit-dialog liquid-material-host" label="切换页面前处理未保存修改" onClose={continueResearchEditing}>
            <LiquidMaterialBackdrop />
            <h3>有未保存的调整</h3>
            <p>切换到{PAGE_LABELS[navigation.pending.page]}会放弃当前调整，已保存的内容仍保留。你也可以继续编辑。</p>
            <div className="rworkbench-exit-dialog-actions">
              <button type="button" className="rins-btn rins-btn-primary" autoFocus onClick={continueResearchEditing}>继续编辑</button>
              <button type="button" className="rins-btn" onClick={() => { const intent = navigationGuard.discardAndNavigate(); if (intent) commitNavigation(intent); }}>放弃修改并切换</button>
            </div>
          </ModalDialog>}

          {authPromptOpen && (
            <WorkspaceAuthDialog label={user ? "管理账户" : "登录后继续创作"} onClose={() => setAuthPromptOpen(false)}>
                <EntryGateway
                  compact
                  onSignedOut={() => { setAuthPromptOpen(false); sendEntryEvent({ type: "RETURN_TO_GATEWAY", authenticated: false }); }}
                  authView={effectiveEntryState.authView === "account" && !user ? "login" : effectiveEntryState.authView}
                  onAuthViewChange={setAuthView}
                  onAuthenticated={handleAuthenticated}
                  onGuest={handleGuest}
                  onCancel={() => setAuthPromptOpen(false)}
                />
            </WorkspaceAuthDialog>
          )}
        </div>
      )}
    </ProductShell>
  );
}
