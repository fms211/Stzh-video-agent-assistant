"use client";
import { useCompositionGuard } from "@/app/hooks/useCompositionGuard";
import { MaterialSelect } from "@/app/components/MaterialSelect";
import { LiquidMaterialBackdrop } from "@/app/components/LiquidMaterialBackdrop";

// 插件中心 — 四区域路由（发现 / 账户插件库 / 项目插件 / 恢复与诊断）
// 规划 §8.1：subnav 四段；右侧固定项目选择器与「从来源安装」按钮；
// 全部数据经 PluginCenterAdapter（Mock），组件不直接改状态数组。

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Compass, LibraryBig, FolderKanban, LifeBuoy } from "lucide-react";
import type { PluginCenterAdapter } from "@/app/lib/plugin-center/adapter";
import { PluginDiscover } from "./PluginDiscover";
import { PluginLibrary } from "./PluginLibrary";
import { ProjectPlugins } from "./ProjectPlugins";
import { PluginRecovery } from "./PluginRecovery";
import { PluginInstallFlow } from "./PluginInstallFlow";
import { PluginDialog } from "./PluginDialog";
import type { PluginSource } from "@/app/lib/plugin-center/types";
import { usePluginRuntime } from "../plugin-slots/PluginRuntimeProvider";
import "./PluginCenter.css";

export type PluginView = "discover" | "library" | "project" | "recovery";
export type PluginProjectDraft = { name: string; onChange: (name: string) => void; onSaved: (submittedName: string) => void };

type Props = {
  adapter: PluginCenterAdapter;
  projects: string[];
  projectLabels?: Record<string, string>;
  onCreateProject?: (name: string) => Promise<{ id: string; name: string }>;
  onAuthRequired: () => void;
  authenticated: boolean;
  projectDraft?: PluginProjectDraft;
};

const VIEWS: Array<{ key: PluginView; label: string; icon: typeof Compass }> = [
  { key: "discover", label: "发现", icon: Compass },
  { key: "library", label: "账户插件库", icon: LibraryBig },
  { key: "project", label: "项目插件", icon: FolderKanban },
  { key: "recovery", label: "恢复与诊断", icon: LifeBuoy },
];

export default function PluginCenter({ adapter, projects, projectLabels = {}, onCreateProject, onAuthRequired, authenticated, projectDraft }: Props) {
  const composition = useCompositionGuard();
  const pluginRuntime = usePluginRuntime();
  const [view, setView] = useState<PluginView>("discover");
  const [activeProjectId, setActiveProjectId] = useState<string>(projects[0] ?? "");
  const [installSourceOpen, setInstallSourceOpen] = useState(false);
  const [source, setSource] = useState<PluginSource | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [localProjectName, setLocalProjectName] = useState("");
  const projectName = projectDraft?.name ?? localProjectName;
  const setProjectName = projectDraft?.onChange ?? setLocalProjectName;
  const [refreshKey, setRefreshKey] = useState(0);
  const installButton = useRef<HTMLButtonElement>(null);
  const projectInput = useRef<HTMLInputElement>(null);
  const live = useRef(true);
  const [discardProjectOpen, setDiscardProjectOpen] = useState(false);
  useEffect(() => { live.current = true; return () => { live.current = false; }; }, []);
  const closeInstallFlow = () => {
    setSource(null);
    requestAnimationFrame(() => { installButton.current?.focus({ preventScroll: true }); });
  };

  const effectiveProjects = useMemo(() => projects, [projects]);

  useEffect(() => {
    if (!effectiveProjects.includes(activeProjectId)) setActiveProjectId(effectiveProjects[0] || "");
  }, [effectiveProjects, activeProjectId]);

  useEffect(() => {
    if (pluginRuntime.projectId && projects.includes(pluginRuntime.projectId)) setActiveProjectId(pluginRuntime.projectId);
  }, [pluginRuntime.projectId, projects]);

  const openInstallFlow = useCallback(() => {
    if (!authenticated) {
      onAuthRequired();
      return;
    }
    setInstallSourceOpen(true);
  }, [authenticated, onAuthRequired]);

  return (
    <div className="pc" data-testid="plugin-center">
      {message && <p role="status" className="pc-note">{message}</p>}
      <div className="pc__subnav" role="tablist" aria-label="插件中心区域">
        {VIEWS.map(({ key, label, icon: Icon }) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={view === key}
            className={`pc__subnav-btn${view === key ? " is-active" : ""}`}
            onClick={() => setView(key)}
          >
            <Icon aria-hidden="true" size={14} /> {label}
          </button>
        ))}
        <div className="pc__subnav-spacer" />
        <label className="pc__project-picker">
          <span className="pc__project-label">项目</span>
          <MaterialSelect value={activeProjectId} onValueChange={selectedValue => { setActiveProjectId(selectedValue); pluginRuntime.selectProject(selectedValue); }} aria-label="选择项目">
            {!effectiveProjects.length && <option value="">请先创建项目</option>}
            {effectiveProjects.map((project) => (
              <option key={project} value={project}>
                {projectLabels[project] || project}
              </option>
            ))}
          </MaterialSelect>
        </label>
        <button type="button" ref={installButton} className="pc__install-btn edge-glow--interactive" onClick={openInstallFlow}>
          从来源安装
        </button>
      </div>

      {onCreateProject && <form {...composition.handlers} aria-busy={busy || undefined} className="pc-project-create" onSubmit={(event) => {
        event.preventDefault(); if (!authenticated) { onAuthRequired(); return; } if (!projectName.trim() || busy) return;
        const submittedName = projectName.trim();
        setBusy(true); setMessage("");
        void onCreateProject(submittedName).then((project) => {
          projectDraft?.onSaved(submittedName);
          if (!live.current) return;
          setActiveProjectId(project.id); pluginRuntime.selectProject(project.id);
          if (!projectDraft) setLocalProjectName(current => current.trim() === submittedName ? "" : current);
          setView("project"); setMessage("项目已创建。");
        }).catch((error) => {
          if (!live.current) return;
          const detail = error instanceof Error ? error.message : "创建项目失败";
          const status = error && typeof error === "object" && "status" in error ? Number(error.status) : NaN;
          setMessage(Number.isFinite(status) && status >= 400 && status < 500
            ? `创建项目失败：${detail}。输入已保留。`
            : `创建结果尚未确认：${detail}。输入已保留，请刷新项目列表核对后再决定是否重试。`);
        })
          .finally(() => { if (live.current) setBusy(false); });
      }}>
        <input ref={projectInput} data-unsaved-navigation-focus aria-label="新项目名称" placeholder="新项目名称" value={projectName} disabled={busy || !authenticated} onChange={(event) => setProjectName(event.target.value)} maxLength={100} />
        <button type="submit" className="pc-btn" disabled={busy || !authenticated || !projectName.trim()}>{busy ? "处理中…" : "新建项目"}</button>
        {!!projectName.trim() && <button type="button" className="pc-btn" disabled={busy} onClick={() => setDiscardProjectOpen(true)}>取消项目草稿</button>}
      </form>}
      {discardProjectOpen && <PluginDialog label="放弃未保存的项目名称" onClose={() => setDiscardProjectOpen(false)}>
        <div className="pc-stepper__panel liquid-material-host"><LiquidMaterialBackdrop />
          <div className="pc-stepper__head"><h3>有未保存的项目名称</h3></div>
          <div className="pc-stepper__body"><p>继续编辑保留当前名称，放弃后才清空输入。</p></div>
          <div className="pc-stepper__foot">
            <button type="button" className="pc-btn" autoFocus onClick={() => setDiscardProjectOpen(false)}>继续编辑</button>
            <button type="button" className="pc-btn pc-btn--primary" onClick={() => { setProjectName(""); setDiscardProjectOpen(false); requestAnimationFrame(() => { projectInput.current?.focus({ preventScroll: true }); }); }}>放弃项目草稿</button>
          </div>
        </div>
      </PluginDialog>}

      {installSourceOpen && <PluginDialog label="选择插件来源" busy={busy} onClose={() => setInstallSourceOpen(false)}>
        <div className="pc-stepper__panel">
          <div className="pc-stepper__head"><h3>选择插件来源</h3><button type="button" className="pc-btn" onClick={() => setInstallSourceOpen(false)} disabled={busy}>关闭</button></div>
          <div className="pc-stepper__body">
            <button type="button" className="pc-btn" onClick={() => { setSource({ type: "npm", spec: "" }); setInstallSourceOpen(false); }}>npm 包</button>
            <button type="button" className="pc-btn" onClick={() => { setSource({ type: "git", url: "", ref: null }); setInstallSourceOpen(false); }}>GitHub 仓库</button>
            <label className="pc-local-upload">本地插件包（.zip / .stzhplugin）
              <input type="file" aria-label="上传本地插件包" accept=".zip,.stzhplugin" disabled={busy} onChange={(event) => {
                const file = event.target.files?.[0]; if (!file) return;
                if (!adapter.uploadLocalPackage) { setMessage("当前连接未提供本地上传能力"); return; }
                setBusy(true); setMessage("");
                void adapter.uploadLocalPackage(file).then((source) => { setSource(source); setInstallSourceOpen(false); })
                  .catch((error) => setMessage(error instanceof Error ? error.message : "上传失败")).finally(() => setBusy(false));
              }} />
            </label>
            {busy && <p role="status">正在上传插件包…</p>}
          </div>
        </div>
      </PluginDialog>}
      {source && <PluginInstallFlow adapter={adapter} source={source} onClose={closeInstallFlow} onInstalled={() => { closeInstallFlow(); setView("library"); setRefreshKey((key) => key + 1); setMessage("插件已安装到账户库，可在项目中启用。"); }} />}

      {view === "discover" && <PluginDiscover adapter={adapter} authenticated={authenticated} onAuthRequired={onAuthRequired} />}
      {view === "library" && <PluginLibrary key={refreshKey} adapter={adapter} />}
      {view === "project" && (activeProjectId ? <ProjectPlugins key={activeProjectId} adapter={adapter} projectId={activeProjectId} authenticated={authenticated} onAuthRequired={onAuthRequired} /> : <p className="pc-empty">创建项目后，可选择插件及版本。</p>)}
      {view === "recovery" && (activeProjectId ? <PluginRecovery key={activeProjectId} adapter={adapter} projectId={activeProjectId} /> : <p className="pc-empty">请选择或创建项目后查看运行恢复。</p>)}
    </div>
  );
}
