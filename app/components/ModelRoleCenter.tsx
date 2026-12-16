"use client";

import { toast } from "./Toast";
import { useCompositionGuard } from "@/app/hooks/useCompositionGuard";
import { MaterialSelect } from "@/app/components/MaterialSelect";

import { FormEvent, useCallback, useEffect, useId, useImperativeHandle, useLayoutEffect, useRef, useState, type Ref } from "react";
import { Bot, Boxes, KeyRound, Plus, PlugZap, RefreshCw, ShieldAlert, Sparkles, Trash2, UserRoundCog } from "lucide-react";
import { captureCreativeApi, creativeApi, type AgentRole, type SafeProvider } from "@/app/lib/creative-agent-api";
import type { PluginCenterAdapter } from "@/app/lib/plugin-center/adapter";
import PluginCenter, { type PluginProjectDraft } from "@/app/components/plugin-center/PluginCenter";
import { PluginSlot } from "@/app/components/plugin-slots/PluginSlot";
import type { AccessMode } from "@/app/lib/entry-flow";
import { emptyProvider, PROVIDER_PRESETS } from "@/app/lib/provider-presets";
import { ModelProviderForm } from "./ModelProviderForm";
import { StatusGlow } from "./StatusGlow";
import { ModalDialog } from "./ModalDialog";
import { LiquidMaterialBackdrop } from "./LiquidMaterialBackdrop";

type RoleCard = Pick<AgentRole, "name" | "prompt" | "capabilities"> & { defaultProviderId?: string | null; enabled?: boolean };
const emptyRole = (): RoleCard => ({ name: "", prompt: "", capabilities: [], defaultProviderId: null });
type Plugin = { id: string; name: string; version: string; enabled: number; change_note: string };

type MainTab = "models" | "roles" | "plugins";
type DeletionTarget = { kind: "provider" | "role"; id: string; name: string };
type OperationResult = { state: "confirmed" | "rejected" | "unconfirmed" | "cancelled"; message?: string };

function readInitialTab(): MainTab {
  if (typeof window === "undefined") return "models";
  const params = new URLSearchParams(window.location.search);
  const value = params.get("center");
  return value === "roles" || value === "plugins" ? value : "models";
}

export type ModelRoleCenterHandle = { resumeUnsavedEditing: () => boolean };
export default function ModelRoleCenter({ accessMode, onAuthRequired, pluginCenterAdapter, onUnsavedChange, ref }: { accessMode: AccessMode; onAuthRequired: () => void; pluginCenterAdapter?: PluginCenterAdapter | null; onUnsavedChange?: (dirty: boolean) => void; ref?: Ref<ModelRoleCenterHandle> }) {
  const composition = useCompositionGuard();
  const authenticated = accessMode === "authenticated";
  const [mainTab, setMainTab] = useState<MainTab>(readInitialTab);
  const [providers, setProviders] = useState<SafeProvider[]>([]);
  const [roles, setRoles] = useState<AgentRole[]>([]);
  const [plugins, setPlugins] = useState<Plugin[]>([]);
  const [providerForm, setProviderForm] = useState(emptyProvider);
  const [providerFormVersion, setProviderFormVersion] = useState(0);
  const [editingProviderId, setEditingProviderId] = useState<string | null>(null);
  const [editingRoleId, setEditingRoleId] = useState<string | null>(null);
  const [roleForm, setRoleForm] = useState<RoleCard>({ name: "", prompt: "", capabilities: [], defaultProviderId: null });
  const [roleBrief, setRoleBrief] = useState("");
  const [candidate, setCandidate] = useState<RoleCard | null>(null);
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const [reading, setReading] = useState(authenticated);
  const [loaded, setLoaded] = useState(false);
  const [deletion, setDeletion] = useState<DeletionTarget | null>(null);
  const [deletionError, setDeletionError] = useState("");
  const [deletionUnconfirmed, setDeletionUnconfirmed] = useState(false);
  const deletionTitleId = useId();
  const deletionDescriptionId = useId();
  const [providerBaseline, setProviderBaseline] = useState(emptyProvider);
  const [discardProviderAction, setDiscardProviderAction] = useState<(() => void) | null>(null);
  const [roleBaseline, setRoleBaseline] = useState<RoleCard>(emptyRole);
  const [projectDraftName, setProjectDraftName] = useState("");
  const [projectListRevision, setProjectListRevision] = useState(0);
  const formDrafts = useRef({ provider: false, role: false, projectName: "" });
  const providerDirty = JSON.stringify(providerForm) !== JSON.stringify(providerBaseline);
  const roleDirty = JSON.stringify(roleForm) !== JSON.stringify(roleBaseline) || !!roleBrief.trim() || !!candidate;
  const projectDirty = !!projectDraftName.trim();
  useLayoutEffect(() => { formDrafts.current = { provider: providerDirty, role: roleDirty, projectName: projectDraftName }; }, [providerDirty, roleDirty, projectDraftName]);
  const publishDirty = () => onUnsavedChange?.(authenticated && (formDrafts.current.provider || formDrafts.current.role || !!formDrafts.current.projectName.trim()));
  useEffect(() => { onUnsavedChange?.(authenticated && (providerDirty || roleDirty || projectDirty)); }, [authenticated, providerDirty, roleDirty, projectDirty, onUnsavedChange]);
  useEffect(() => () => onUnsavedChange?.(false), [onUnsavedChange]);
  const changeProviderForm = (value: typeof providerForm) => {
    setProviderForm(value);
    formDrafts.current.provider = JSON.stringify(value) !== JSON.stringify(providerBaseline); publishDirty();
  };
  const loadProviderForm = (value: typeof providerForm, id: string | null) => {
    setProviderForm(value); setProviderBaseline(value); setEditingProviderId(id);
    formDrafts.current.provider = false; publishDirty();
  };
  const requestProviderChange = (action: () => void) => {
    if (providerDirty) setDiscardProviderAction(() => action); else action();
  };
  const changeRoleForm = (value: RoleCard) => {
    setRoleForm(value);
    formDrafts.current.role = JSON.stringify(value) !== JSON.stringify(roleBaseline) || !!roleBrief.trim() || !!candidate; publishDirty();
  };
  const changeRoleBrief = (value: string) => {
    setRoleBrief(value);
    formDrafts.current.role = JSON.stringify(roleForm) !== JSON.stringify(roleBaseline) || !!value.trim() || !!candidate; publishDirty();
  };
  const changeCandidate = (value: RoleCard) => { setCandidate(value); formDrafts.current.role = true; publishDirty(); };
  const loadRoleForm = (value: RoleCard, id: string | null) => {
    setRoleForm(value); setRoleBaseline(value); setEditingRoleId(id); setCandidate(null); setRoleBrief("");
    formDrafts.current.role = false; publishDirty();
  };
  const requestRoleChange = (action: () => void) => {
    if (roleDirty) setDiscardProviderAction(() => action); else action();
  };
  const mounted = useRef(true);
  const requests = useRef(new Set<AbortController>());
  const latestRead = useRef<AbortController | null>(null);
  const operation = useRef<AbortController | null>(null);
  const centerElement = useRef<HTMLElement | null>(null);
  const editingFrom=useRef<{id:string;tab:MainTab} | null>(null);
  useLayoutEffect(()=>{
    const root=centerElement.current;
    if (!root || busy || reading) return;
    const id=mainTab==="models" ? editingProviderId : mainTab==="roles" ? editingRoleId : null;
    const previous=editingFrom.current;
    if(previous && previous.tab!==mainTab)editingFrom.current=null;
    if(id && previous?.id===id && previous.tab===mainTab)return;
    const row=previous?.tab===mainTab
      ? Array.from(root.querySelectorAll<HTMLElement>("[data-record-id]")).find(node=>node.dataset.recordId===previous.id) : null;
    const target=id?root.querySelector<HTMLElement>("[data-unsaved-navigation-focus]"):row?.querySelector<HTMLElement>("button");
    editingFrom.current=id ? {id,tab:mainTab}:null;
    if(!target)return;
    const handle=requestAnimationFrame(()=>{
      if(!target.isConnected)return;
      const block=id?target.closest("form"):row;
      (block || target).scrollIntoView({block:id?"start":"nearest",behavior:"instant"});
      target.focus({preventScroll:true});
      if(!id && row && !window.matchMedia("(prefers-reduced-motion: reduce)").matches && document.documentElement.dataset.reducedMotion!=="true")
        row.animate([{backgroundColor:"#33548275"},{backgroundColor:getComputedStyle(row).backgroundColor}],{duration:240});
    });
    return ()=>cancelAnimationFrame(handle);
  },[busy,reading,mainTab,editingProviderId,editingRoleId]);
  const projectDraft: PluginProjectDraft = {
    name: projectDraftName,
    onChange(value) { setProjectDraftName(value); formDrafts.current.projectName = value; publishDirty(); },
    onSaved(submittedName) {
      if (!mounted.current) return;
      if (formDrafts.current.projectName.trim() === submittedName) {
        formDrafts.current.projectName = ""; setProjectDraftName(""); publishDirty();
      }
      setProjectListRevision(revision => revision + 1);
    },
  };
  useImperativeHandle(ref, () => ({
    resumeUnsavedEditing() {
      if (!mounted.current || !authenticated) return false;
      const dirty = { models: formDrafts.current.provider, roles: formDrafts.current.role, plugins: !!formDrafts.current.projectName.trim() };
      const target = dirty[mainTab] ? mainTab : (["models", "roles", "plugins"] as const).find(tab => dirty[tab]);
      if (!target) return false;
      setMainTab(target);
      requestAnimationFrame(() => {
        if (!mounted.current) return;
        const selector = target === "plugins" ? '[aria-label="新项目名称"]'
          : target === "roles" && roleBrief.trim() && !candidate && JSON.stringify(roleForm) === JSON.stringify(roleBaseline)
            ? '[aria-label="角色生成说明"]' : '[data-unsaved-navigation-focus]';
        const node = Array.from(centerElement.current?.querySelectorAll<HTMLElement>(selector) || []).find(node => node.getClientRects().length);
        node?.focus({ preventScroll: true });
      });
      return true;
    },
  }), [authenticated, mainTab, roleBrief, candidate, roleForm, roleBaseline]);

  const refresh = useCallback(async (initiator?: AbortController) => {
    if (!mounted.current || !authenticated || (operation.current && operation.current !== initiator)) return false;
    latestRead.current?.abort();
    const controller = new AbortController();
    latestRead.current = controller; requests.current.add(controller);
    const current = () => mounted.current && !controller.signal.aborted && latestRead.current === controller;
    const request = captureCreativeApi();
    setReading(true);
    try {
      const [modelData, roleData, pluginData] = await Promise.all([
        request<{ providers: SafeProvider[] }>("/api/model-providers", { signal: controller.signal }),
        request<{ roles: AgentRole[] }>("/api/agent-roles", { signal: controller.signal }),
        request<{ plugins: Plugin[] }>("/api/admin/plugins", { signal: controller.signal }),
      ]);
      if (!current()) return false;
      setProviders(modelData.providers); setRoles(roleData.roles); setPlugins(pluginData.plugins);
      setLoaded(true);
      return true;
    } catch (cause) {
      if (current() && !(cause instanceof DOMException && cause.name === "AbortError")) setStatus(cause instanceof Error ? cause.message : "无法读取模型中心");
      return false;
    } finally {
      if (current()) setReading(false);
      requests.current.delete(controller);
      if (latestRead.current === controller) latestRead.current = null;
    }
  }, [authenticated]);
  useEffect(() => {
    mounted.current = true;
    const pending = requests.current;
    const timer = window.setTimeout(() => { setBusy(false); void refresh(); }, 0);
    return () => {
      window.clearTimeout(timer); mounted.current = false;
      for (const controller of pending) controller.abort(); pending.clear();
      latestRead.current = null; operation.current = null;
    };
  }, [refresh]);

  const runOperation = async (action: (request: typeof creativeApi, current: () => boolean) => Promise<void>, fallback: string): Promise<OperationResult> => {
    if (!mounted.current || !authenticated || operation.current) return { state: "cancelled" };
    latestRead.current?.abort(); latestRead.current = null;
    setReading(false);
    const controller = new AbortController(); operation.current = controller; requests.current.add(controller);
    const current = () => mounted.current && !controller.signal.aborted && operation.current === controller;
    const captured = captureCreativeApi();
    const request = <T,>(path: string, options: RequestInit = {}): Promise<T> => {
      if (!current()) return Promise.reject(new DOMException("当前操作已取消", "AbortError"));
      return captured<T>(path, { ...options, signal: controller.signal });
    };
    setStatus(""); setBusy(true);
    try {
      await action(request, current);
      if (!current()) return { state: "cancelled" };
      await refresh(controller);
      return { state: current() ? "confirmed" : "cancelled" };
    } catch (cause) {
      if (!current() || (cause instanceof DOMException && cause.name === "AbortError")) return { state: "cancelled" };
      const message = cause instanceof Error ? cause.message : fallback;
      const statusCode = cause && typeof cause === "object" && "status" in cause ? Number(cause.status) : NaN;
      if (!Number.isFinite(statusCode) || statusCode >= 500) {
        // A missing/error reply does not undo an already committed mutation.
        // Read authoritative state; never automatically repeat the write/model call.
        const reread = await refresh(controller);
        if (!current()) return { state: "cancelled" };
        const feedback = `${message}。${reread ? "已重新读取当前列表，请核对操作结果后再决定是否重试。" : "当前结果尚未确认，请先重新读取状态；不要重复提交或重新调用模型。"}`;
        setStatus(feedback);
        return { state: "unconfirmed", message: feedback };
      }
      setStatus(message);
      return { state: "rejected", message };
    } finally {
      const active = current(); requests.current.delete(controller);
      if (operation.current === controller) operation.current = null;
      if (active) setBusy(false);
    }
  };
  // 主标签 → URL query（center=plugins&…）刷新恢复（规划 Task 11 Step 3）
  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    if (mainTab === "models") params.delete("center");
    else params.set("center", mainTab);
    const query = params.toString();
    window.history.replaceState(null, "", query ? `?${query}` : window.location.pathname);
  }, [mainTab]);
  const saveProvider = async (event: FormEvent) => {
    event.preventDefault();
    await runOperation(async (request, current) => {
      await request(editingProviderId ? `/api/model-providers/${encodeURIComponent(editingProviderId)}` : "/api/model-providers", { method: editingProviderId ? "PUT" : "POST", body: JSON.stringify({ ...providerForm, contextWindowTokens: providerForm.contextWindowTokens.trim() ? Number(providerForm.contextWindowTokens) : null, maxOutputTokens: Number(providerForm.maxOutputTokens), safetyMarginTokens: Number(providerForm.safetyMarginTokens) }) });
      if (!current()) return;
      loadProviderForm(emptyProvider, null); setProviderFormVersion(version=>version+1); setStatus("模型已保存。修改连接配置后需要重新验证；密钥不会回传。");
    }, "保存失败");
  };
  const testProvider = async (id: string) => {
    await runOperation(async (request, current) => {
      await request(`/api/model-providers/${encodeURIComponent(id)}/test`, { method: "POST", body: "{}" });
      if (current()) setStatus("模型连接验证成功。");
    }, "验证失败");
  };
  const generateRoleCard = async () => {
    if (!roleBrief.trim()) return;
    await runOperation(async (request, current) => {
      const data = await request<{ card: RoleCard }>("/api/agent-roles/suggest", { method: "POST", body: JSON.stringify({ description: roleBrief }) });
      if (current()) { setEditingRoleId(null); setCandidate(data.card); }
    }, "角色卡生成失败");
  };
  const saveRole = async (event: FormEvent) => {
    event.preventDefault(); const value = candidate || roleForm;
    await runOperation(async (request, current) => {
      const saved = await request<{role:{id:string}}>(editingRoleId ? `/api/agent-roles/${encodeURIComponent(editingRoleId)}` : "/api/agent-roles", { method: editingRoleId ? "PUT" : "POST", body: JSON.stringify(value) });
      if (!current()) return;
      editingFrom.current = { id: saved.role.id, tab: "roles" };
      loadRoleForm(emptyRole(), null);
      toast.success("角色已保存到个人角色库");
    }, "保存角色失败");
  };
  const editProvider = (provider: SafeProvider) => {
    requestProviderChange(() => {
    const preset = PROVIDER_PRESETS.find(item=>item.baseUrl===provider.baseUrl && item.protocol===provider.protocol);
    setProviderFormVersion(version=>version+1);
    loadProviderForm({ name: provider.name, protocol: provider.protocol, baseUrl: provider.baseUrl, model: provider.model, apiKey: "", makeActive: provider.isActive, vendorId: provider.vendorId || preset?.vendorId || "custom", websiteUrl: provider.websiteUrl || preset?.websiteUrl || "", thinkingMode: provider.thinkingMode || "default", contextWindowTokens: provider.contextWindowTokens == null ? "" : String(provider.contextWindowTokens), maxOutputTokens: String(provider.maxOutputTokens ?? 2000), safetyMarginTokens: String(provider.safetyMarginTokens ?? 1024), outputTokenParameter: provider.outputTokenParameter || "max_tokens" }, provider.id);
    setStatus("");
    });
  };
  const editRole = (role: AgentRole) => {
    requestRoleChange(() => {
    loadRoleForm({ name: role.name, prompt: role.prompt, capabilities: [...role.capabilities], defaultProviderId: role.defaultProviderId, enabled: role.enabled }, role.id);
    setStatus("");
    });
  };
  const mutateItem = async (path: string, method: "PUT" | "DELETE", body?: Record<string, unknown>) => {
    return runOperation(async (request, current) => {
      await request(path, { method, ...(body ? { body: JSON.stringify(body) } : {}) });
      if (!current()) return;
      const deletedId = method === "DELETE" ? decodeURIComponent(path.slice(path.lastIndexOf("/") + 1)) : null;
      if (deletedId && deletedId === editingProviderId) loadProviderForm(emptyProvider, null);
      if (deletedId && deletedId === editingRoleId) loadRoleForm(emptyRole(), null);
      const deletedProviderId = path.startsWith("/api/model-providers/") ? deletedId : null;
      if (deletedProviderId) {
        setRoleForm(current => current.defaultProviderId === deletedProviderId ? { ...current, defaultProviderId: null } : current);
        setRoleBaseline(current => current.defaultProviderId === deletedProviderId ? { ...current, defaultProviderId: null } : current);
        setCandidate(current => current?.defaultProviderId === deletedProviderId ? { ...current, defaultProviderId: null } : current);
      }
      setStatus(deletedProviderId ? "模型已删除，相关角色改为跟随当前激活模型；已有运行快照保留。" : method === "DELETE" ? "已删除。" : "已更新。");
    }, "操作结果尚未确认");
  };
  const requestDeletion = (target: DeletionTarget) => {
    setDeletion(target); setDeletionError(""); setDeletionUnconfirmed(false);
  };
  const confirmDeletion = async () => {
    if (!deletion || busy || deletionUnconfirmed) return;
    const path = deletion.kind === "provider" ? "model-providers" : "agent-roles";
    const result = await mutateItem(`/api/${path}/${encodeURIComponent(deletion.id)}`, "DELETE");
    if (!mounted.current || result.state === "cancelled") return;
    if (result.state === "confirmed") setDeletion(null);
    else { setDeletionError(result.message || "删除结果尚未确认，请返回列表核对。"); setDeletionUnconfirmed(result.state === "unconfirmed"); }
  };
  if (!authenticated) {
    return <section className="model-center" ref={centerElement}><header className="model-center__hero"><div><span><UserRoundCog size={14} /> 账号能力</span><h1 className="page-title"><span className="page-title__shiny">模型与角色</span></h1><p>登录后可安全托管模型密钥、创建角色并配置项目编队。</p></div><button type="button" onClick={onAuthRequired}><KeyRound size={16} />登录后配置</button></header>
      <MainTabs mainTab={mainTab} setMainTab={setMainTab} />
      {mainTab === "plugins" && <PluginsTabBody pluginCenterAdapter={pluginCenterAdapter} accessMode={accessMode} onAuthRequired={onAuthRequired} legacyPlugins={plugins} projectDraft={projectDraft} refreshRevision={projectListRevision} />}
    </section>;
  }
  return <section className="model-center" ref={centerElement}><header className="model-center__hero"><div><span><UserRoundCog size={14} /> 创作配置</span><h1 className="page-title"><span className="page-title__shiny">模型与角色</span></h1><p>{mainTab==="models" ? "添加模型连接，验证后供助手和工作流使用。" : mainTab==="roles" ? "管理个人角色与分工，项目中可以单独调整。" : "查找插件、核对权限并管理项目中启用的版本。"}</p></div><button type="button" className="edge-glow--interactive" disabled={busy || reading} onClick={() => { setStatus(""); if (mainTab === "plugins") setProjectListRevision(revision => revision + 1); void refresh(); }} aria-label="刷新模型与角色中心"><RefreshCw size={16} />刷新</button></header>
    <MainTabs mainTab={mainTab} setMainTab={setMainTab} />
    {busy && <p className="model-center__status" role="status">正在处理操作，请稍候…</p>}
    {reading && !busy && <p className="model-center__status" role="status">正在读取模型与角色…</p>}
    {status && <p className="model-center__status" role="status">{status}</p>}
    {mainTab === "models" && <div className="model-center__grid"><section className="center-card center-card--models edge-glow edge-glow-subtle"><header><div><KeyRound size={18} /><h2>已托管模型</h2></div><small>服务端加密 · 按账号隔离</small></header><div className="provider-list">{providers.length ? providers.map((provider) => <article key={provider.id} data-record-id={provider.id}><div><b>{provider.name}{provider.isActive ? " · 默认" : ""}</b><span>{provider.model} · {provider.protocol}</span></div><small>{provider.hasSecret ? `已保存密钥 •••• ${provider.keyLast4 || ""}` : "需要重新录入密钥"}</small><div className="provider-list__actions"><button type="button" disabled={busy} onClick={() => editProvider(provider)}>编辑</button><button type="button" disabled={busy || editingProviderId === provider.id} onClick={() => void mutateItem(`/api/model-providers/${encodeURIComponent(provider.id)}`, "PUT", { makeActive: !provider.isActive })}>{provider.isActive ? "取消默认" : "设为默认"}</button><button type="button" className="edge-glow--interactive" onClick={() => void testProvider(provider.id)} disabled={busy}><StatusGlow value={provider.verifiedAt || ""} success={!!provider.verifiedAt}>{provider.verifiedAt ? "已验证" : "验证连接"}</StatusGlow></button><button type="button" className="danger" disabled={busy} aria-label={`删除模型 ${provider.name}`} onClick={() => requestDeletion({ kind: "provider", id: provider.id, name: provider.name })}> <Trash2 size={14} /></button></div></article>) : <p className="center-empty">{loaded ? "请在下方选择厂商并配置第一条模型连接。" : reading ? "正在读取已保存的模型连接…" : "模型连接尚未读取成功，请点击页面上方刷新。"}</p>}</div><ModelProviderForm key={`${editingProviderId || "new"}:${providerFormVersion}`} value={providerForm} editingProviderId={editingProviderId} hasSavedSecret={!!editingProviderId && providers.some(provider=>provider.id===editingProviderId && provider.hasSecret)} busy={busy} dirty={providerDirty} onChange={changeProviderForm} onSubmit={saveProvider} onCancel={() => requestProviderChange(() => { loadProviderForm(emptyProvider, null); setProviderFormVersion(version => version + 1); })} /></section>
    </div>}
    {mainTab === "roles" && <div className="model-center__grid">
      <section className="center-card center-card--roles edge-glow edge-glow-subtle"><header><div><Bot size={18} /><h2>个人角色库</h2></div><small>复制到项目后可单独调整</small></header><div className="role-list">{roles.length ? roles.map((role) => <article key={role.id} data-record-id={role.id}><b>{role.name}{role.enabled ? "" : " · 已停用"}</b><p>{role.prompt}</p><div>{role.capabilities.map((capability) => <span key={capability}>{capability}</span>)}</div><div className="role-list__actions"><button type="button" disabled={busy} onClick={() => editRole(role)}>编辑</button><button type="button" disabled={busy || editingRoleId === role.id} onClick={() => void mutateItem(`/api/agent-roles/${encodeURIComponent(role.id)}`, "PUT", { enabled: !role.enabled })}>{role.enabled ? "停用" : "启用"}</button><button type="button" className="danger" disabled={busy} aria-label={`删除${role.name}`} onClick={() => requestDeletion({ kind: "role", id: role.id, name: role.name })}><Trash2 size={14} /></button></div></article>) : <p className="center-empty">{loaded ? "还没有角色。标准协作会临时使用主管、研究、创意、审校四角色。" : reading ? "正在读取个人角色库…" : "角色库尚未读取成功，请点击页面上方刷新。"}</p>}</div><div className="role-generator" inert={busy} aria-busy={busy}><h3><Sparkles size={15} />让 AI 生成角色卡</h3><textarea className="collab-border-flow" value={roleBrief} aria-label="角色生成说明" onChange={(event) => changeRoleBrief(event.target.value)} placeholder="例如：我需要一个擅长分析国风短片服装与材质一致性的角色。" /><button type="button" className="edge-glow--interactive" onClick={() => void generateRoleCard()} disabled={busy || !roleBrief.trim()}>AI 生成角色卡</button></div><form {...composition.handlers} className="role-form" onSubmit={saveRole} inert={busy} aria-busy={busy}><h3>{editingRoleId ? "编辑角色" : "新增角色"}</h3>{candidate && <div className="candidate-card"><strong>待确认角色卡</strong><label>名称<input className="collab-border-flow" data-unsaved-navigation-focus value={candidate.name} onChange={(event) => changeCandidate({ ...candidate, name: event.target.value })} /></label><label>角色提示词<textarea className="collab-border-flow" value={candidate.prompt} onChange={(event) => changeCandidate({ ...candidate, prompt: event.target.value })} /></label><label>能力标签（逗号分隔）<input className="collab-border-flow" value={candidate.capabilities.join(", ")} onChange={(event) => changeCandidate({ ...candidate, capabilities: event.target.value.split(/[,，]/).map((item) => item.trim()) })} /></label></div>} {!candidate && <><label>手动角色名称<input className="collab-border-flow" data-unsaved-navigation-focus value={roleForm.name} onChange={(event) => changeRoleForm({ ...roleForm, name: event.target.value })} /></label><label>角色提示词<textarea className="collab-border-flow" value={roleForm.prompt} onChange={(event) => changeRoleForm({ ...roleForm, prompt: event.target.value })} /></label><label>能力标签（逗号分隔）<input className="collab-border-flow" value={roleForm.capabilities.join(", ")} onChange={(event) => changeRoleForm({ ...roleForm, capabilities: event.target.value.split(/[,，]/).map(item => item.trim()) })} /></label></>}<label>角色默认模型<MaterialSelect aria-label="绑定模型" className="collab-border-flow" value={(candidate || roleForm).defaultProviderId || ""} onValueChange={selectedValue => candidate ? changeCandidate({ ...candidate, defaultProviderId: selectedValue || null }) : changeRoleForm({ ...roleForm, defaultProviderId: selectedValue || null })}><option value="">跟随当前激活模型</option>{providers.map((provider) => <option key={provider.id} value={provider.id}>{provider.name} · {provider.model}</option>)}</MaterialSelect></label><button type="submit" className="edge-glow--interactive" disabled={busy || !(candidate ? candidate.name && candidate.prompt : roleForm.name && roleForm.prompt)}><Plus size={16} />{editingRoleId ? "保存修改" : "确认保存角色"}</button>{(editingRoleId || candidate || roleDirty) && <button type="button" disabled={busy} onClick={() => requestRoleChange(() => loadRoleForm(emptyRole(), null))}>{editingRoleId ? "取消编辑" : "取消角色草稿"}</button>}</form></section>
    </div>}
    {mainTab === "plugins" && <PluginsTabBody pluginCenterAdapter={pluginCenterAdapter} accessMode={accessMode} onAuthRequired={onAuthRequired} legacyPlugins={plugins} projectDraft={projectDraft} refreshRevision={projectListRevision} />}
    {discardProviderAction && <ModalDialog className="rworkbench-exit-dialog liquid-material-host" label="放弃未保存的配置调整" onClose={() => setDiscardProviderAction(null)}>
      <LiquidMaterialBackdrop />
      <h3>有未保存的配置调整</h3>
      <p>继续编辑保留当前输入，放弃后才切换或取消编辑。已保存的连接或角色仍保留。</p>
      <div className="rworkbench-exit-dialog-actions">
        <button type="button" className="rins-btn rins-btn-primary" autoFocus onClick={() => setDiscardProviderAction(null)}>继续编辑</button>
        <button type="button" className="rins-btn" onClick={() => { const action = discardProviderAction; setDiscardProviderAction(null); action(); }}>放弃调整并继续</button>
      </div>
    </ModalDialog>}
    {deletion && <ModalDialog className="model-confirm-overlay" role="alertdialog" labelledBy={deletionTitleId} describedBy={deletionDescriptionId} busy={busy} onClose={() => setDeletion(null)}>
      <div className="model-confirm-panel liquid-material-host"><LiquidMaterialBackdrop />
        <h2 id={deletionTitleId}>{deletion.kind === "provider" ? "删除模型连接？" : "删除个人角色？"}</h2>
        <p className="model-confirm-name">{deletion.name}</p>
        <p id={deletionDescriptionId}>{deletion.kind === "provider" ? "将删除这条已托管连接及密钥。绑定它的个人角色会改为跟随当前激活模型，之后需要另选连接或重新配置。" : "将从个人角色库移除这个角色。之后的新任务需要另选角色；删除前请核对项目编队。"}</p>
        {deletionError && <p role="alert" className="model-confirm-error">{deletionError}</p>}
        <div className="model-confirm-actions">
          <button type="button" autoFocus className="cws-btn" disabled={busy} onClick={() => setDeletion(null)}>{deletionUnconfirmed ? "返回列表核对" : "取消"}</button>
          <button type="button" className="cws-btn cws-btn--danger" disabled={busy || deletionUnconfirmed} onClick={() => void confirmDeletion()}>{busy ? "正在处理…" : "确认删除"}</button>
        </div>
      </div>
    </ModalDialog>}
    <style>{`.model-center__hero{display:flex;justify-content:space-between;gap:20px;align-items:flex-end;margin-bottom:18px}.model-center__hero > div > span{display:flex;align-items:center;gap:7px;color:var(--glow-cool);font: var(--weight-regular) var(--text-caption-size)/var(--text-caption-line) var(--font-ui);letter-spacing:.08em}.model-center h1{margin:8px 0 6px;color:var(--foreground);font-size:clamp(31px,4vw,50px);letter-spacing:-.055em}.model-center__hero p{max-width:720px;margin:0;color:var(--foreground-muted);line-height:1.65}.model-center__hero>button{flex-shrink:0;white-space:nowrap;height:40px;padding:0 12px;border:1px solid var(--border-subtle);border-radius: var(--shape-control);background:var(--space-panel);color:var(--foreground);display:flex;align-items:center;gap:7px;cursor:pointer}.model-center__status{padding:10px 12px;border:1px solid color-mix(in srgb,var(--glow-cool) 28%,var(--border-subtle));border-radius: var(--shape-control);background:color-mix(in srgb,var(--glow-cool) 7%,transparent);color:var(--foreground);font-size: var(--text-label-size); line-height: var(--text-label-line); }.center-card{padding:18px;border:1px solid var(--border-subtle);border-radius: var(--shape-card);background:linear-gradient(145deg,color-mix(in srgb,var(--space-panel) 92%,#000),var(--space-panel));min-width:0}.center-card>header{display:flex;justify-content:space-between;gap:10px;align-items:flex-start;padding-bottom:14px;border-bottom:1px solid var(--border-subtle)}.center-card>header>div{display:flex;gap:8px;align-items:center}.center-card h2{margin:0;font-size: var(--text-heading-size);color:var(--foreground); line-height: var(--text-heading-line); }.center-card header svg{color:var(--glow-warm)}.center-card header small{max-width:140px;color: var(--text-muted);font-size: var(--text-caption-size);line-height: var(--text-caption-line);text-align:right}.provider-list,.role-list,.plugin-list{display:flex;flex-direction:column;gap:8px;margin:14px 0}.provider-list article{display:grid;grid-template-columns:1fr auto;gap:5px 9px;padding:11px;border:1px solid var(--border-subtle);border-radius: var(--shape-control);background:var(--space-surface)}.provider-list b,.role-list b,.plugin-list b{display:block;color:var(--foreground);font-size: var(--text-label-size); line-height: var(--text-label-line); }.provider-list span{display:block;margin-top:2px;color: var(--text-muted);font-size: var(--text-caption-size); line-height: var(--text-caption-line); }.provider-list small{color:var(--glow-cool);font-size: var(--text-caption-size); line-height: var(--text-caption-line); }.provider-list__actions{grid-column:1/-1;display:flex;align-items:center;gap:5px;flex-wrap:wrap}.provider-list button,.role-generator button,.role-form>button,.provider-form>button{border:0;border-radius: var(--shape-control);background:var(--glow-warm);color:var(--space-deep);padding:9px 11px;font-weight: var(--weight-semibold);font-size: var(--text-label-size);display:inline-flex;align-items:center;justify-content:center;gap:6px;cursor:pointer; line-height: var(--text-label-line); }.provider-list button.danger,.role-list button.danger{width:32px;height:32px;padding:0;background:transparent;border:1px solid color-mix(in srgb,var(--error) 35%,var(--border-subtle));color:var(--error);display:grid;place-items:center}.provider-form,.role-form{display:flex;flex-direction:column;gap:9px;margin-top:15px;padding-top:15px;border-top:1px solid var(--border-subtle)}.provider-form h3,.role-generator h3{margin:0;color:var(--foreground);font-size: var(--text-body-size); line-height: var(--text-body-line); }.provider-form label,.role-form label,.candidate-card label{display:flex;flex-direction:column;gap:5px;color: var(--text-muted);font-size: var(--text-label-size);font-weight: var(--weight-medium); line-height: var(--text-label-line); }.provider-form input,.provider-form select,.role-form input,.role-form textarea,.role-generator textarea{box-sizing:border-box;width:100%;border:1px solid var(--border-subtle);border-radius: var(--shape-control);background:var(--space-surface);color:var(--foreground);padding:9px;font-size: var(--text-label-size);font-weight: var(--weight-regular);font-family:var(--font-geist-sans),sans-serif; line-height: var(--text-label-line); }.provider-form .check{flex-direction:row;align-items:center}.two-fields{display:grid;grid-template-columns:1fr .85fr;gap:9px}.role-list article{position:relative;padding:11px;border:1px solid var(--border-subtle);border-radius: var(--shape-control);background:var(--space-surface)}.role-list p{margin:5px 30px 8px 0;color: var(--text-muted);font-size: var(--text-caption-size);line-height: var(--text-caption-line)}.role-list span{display:inline-block;margin-right:4px;padding:3px 6px;border-radius:99px;background:color-mix(in srgb,var(--glow-cool) 12%,transparent);color:var(--glow-cool);font-size: var(--text-caption-size); line-height: var(--text-caption-line); }.role-list__actions{display:flex;align-items:center;gap:6px;margin-top:10px;flex-wrap:wrap}.role-list__actions button{position:static;border:1px solid var(--border-subtle);border-radius: var(--shape-control);padding:7px 10px;color:var(--foreground);background:var(--space-panel);cursor:pointer}.role-list__actions button:disabled{opacity:.5;cursor:not-allowed}.role-generator{padding:13px;border:1px dashed color-mix(in srgb,var(--glow-warm) 40%,var(--border-subtle));border-radius: var(--shape-control);background:color-mix(in srgb,var(--glow-warm) 4%,transparent)}.role-generator h3{display:flex;gap:6px;align-items:center}.role-generator textarea{min-height:74px;margin:10px 0;resize:vertical}.candidate-card{display:flex;flex-direction:column;gap:8px;padding:11px;border:1px solid color-mix(in srgb,var(--glow-cool) 34%,var(--border-subtle));border-radius: var(--shape-control);background:color-mix(in srgb,var(--glow-cool) 6%,var(--space-surface))}.candidate-card strong{color:var(--glow-cool);font-size: var(--text-caption-size); line-height: var(--text-caption-line); }.plugin-warning{display:flex;gap:8px;margin:14px 0;padding:11px;border-radius: var(--shape-control);background:color-mix(in srgb,var(--error) 8%,transparent);color: var(--text-muted);font-size: var(--text-caption-size);line-height: var(--text-caption-line)}.plugin-warning svg{flex-shrink:0;color:var(--error)}.plugin-list article{padding:10px;border:1px solid var(--border-subtle);border-radius: var(--shape-control)}.plugin-list span{color:var(--glow-warm);font-size: var(--text-caption-size); line-height: var(--text-caption-line); }.plugin-list p{margin:5px 0 0;color: var(--text-muted);font-size: var(--text-caption-size); line-height: var(--text-caption-line); }.center-empty{padding:15px 0;color: var(--text-muted);font-size: var(--text-caption-size);line-height: var(--text-caption-line)}.provider-list article,.role-list article,.plugin-list article{transition:border-color .2s var(--ease-out-quart),transform .2s var(--ease-out-quart),box-shadow .2s var(--ease-out-quart)}.provider-list article:hover,.role-list article:hover,.plugin-list article:hover{border-color:color-mix(in srgb,var(--glow-warm) 40%,transparent);transform:translateY(-1px);box-shadow:0 4px 16px rgba(0,0,0,.3),0 0 18px color-mix(in srgb,var(--glow-warm) 10%,transparent)}@media(prefers-reduced-motion:reduce){.provider-list article,.role-list article,.plugin-list article{transition:none}.provider-list article:hover,.role-list article:hover,.plugin-list article:hover{transform:none}}@media(max-width:1050px){.center-card--plugins{grid-column:1/-1}}@media(max-width:700px){.model-center{width:calc(100% - 20px)}.model-center__hero{align-items:flex-start;flex-direction:column}.model-center__grid{grid-template-columns:1fr}.center-card--plugins{grid-column:auto}.two-fields{grid-template-columns:1fr}}.model-center__tabs{display:flex;gap:6px;margin:2px 0 14px;flex-wrap:wrap}.model-center__tab{display:inline-flex;align-items:center;gap:7px;padding:8px 16px;border:1px solid var(--border-subtle);border-radius: var(--shape-control);background:var(--space-panel);color: var(--text-muted);font-size: var(--text-label-size);cursor:pointer;transition:color .16s var(--ease-out-quart),border-color .16s var(--ease-out-quart); line-height: var(--text-label-line); }.model-center__tab:hover{color:var(--foreground);border-color:color-mix(in srgb,var(--glow-warm) 40%,transparent)}.model-center__tab.is-active{color:var(--glow-warm);border-color:var(--glow-warm);background:color-mix(in srgb,var(--glow-warm) 9%,transparent)}.model-center__plugin-tab{display:flex;flex-direction:column;gap:14px}`}</style>
  </section>;
}

// ---- 三主标签 tablist（models | roles | plugins）----

function MainTabs({ mainTab, setMainTab }: { mainTab: MainTab; setMainTab: (tab: MainTab) => void }) {
  const tabs: Array<{ key: MainTab; label: string; icon: typeof Boxes }> = [
    { key: "models", label: "模型", icon: KeyRound },
    { key: "roles", label: "角色", icon: Bot },
    { key: "plugins", label: "插件", icon: Boxes },
  ];
  return (
    <div className="model-center__tabs" role="tablist" aria-label="模型 / 角色 / 插件">
      {tabs.map(({ key, label, icon: Icon }) => (
        <button
          key={key}
          type="button"
          role="tab"
          aria-selected={mainTab === key}
          className={`model-center__tab${mainTab === key ? " is-active" : ""}`}
          onClick={() => setMainTab(key)}
        >
          <Icon aria-hidden="true" size={14} /> {label}
        </button>
      ))}
    </div>
  );
}

// ---- 插件标签：PluginCenter + legacy 系统受信分组 ----

function PluginsTabBody({ pluginCenterAdapter, accessMode, onAuthRequired, legacyPlugins, projectDraft, refreshRevision }: { pluginCenterAdapter?: PluginCenterAdapter | null; accessMode: AccessMode; onAuthRequired: () => void; legacyPlugins: Plugin[]; projectDraft: PluginProjectDraft; refreshRevision: number }) {
  const authenticated = accessMode === "authenticated";
  const [projects, setProjects] = useState<Array<{ id: string; name: string }>>([]);
  const [projectError, setProjectError] = useState("");
  const live = useRef(true);
  useEffect(() => { live.current = true; return () => { live.current = false; }; }, []);
  useEffect(() => {
    if (!authenticated) return;
    let cancelled = false;
    void creativeApi<{ projects: Array<{ id: string; name: string }> }>("/api/creative-projects")
      .then((data) => { if (!cancelled) { setProjects(data.projects); setProjectError(""); } })
      .catch((error) => { if (!cancelled) setProjectError(error instanceof Error ? error.message : "读取项目失败"); });
    return () => { cancelled = true; };
  }, [authenticated, refreshRevision]);
  const createProject = async (name: string) => {
    const { project } = await creativeApi<{ project: { id: string; name: string } }>("/api/creative-projects", { method: "POST", body: JSON.stringify({ name }) });
    if (live.current) setProjects((current) => [...current, project]);
    return project;
  };
  return (
    <div className="model-center__plugin-tab">
      {projectError && <p role="alert">{projectError}</p>}
      {/* 插件槽位：modelCenter.actions（additive，Mock 阶段无贡献时不渲染） */}
      <PluginSlot slot="modelCenter.actions" contributions={[]} projectId="project-a" />
      <section className="center-card center-card--plugins edge-glow edge-glow-subtle">
        <header>
          <div><PlugZap size={18} /><h2>系统插件登记</h2></div>
          <small>管理员维护 · 全站可见</small>
        </header>
        <div className="plugin-warning"><ShieldAlert size={17} />系统插件可访问服务器资源。请仅安装已审核的版本，升级前记录版本和变更。</div>
        {legacyPlugins.length ? <div className="plugin-list">{legacyPlugins.map((plugin) => <article key={plugin.id}><b>{plugin.name}</b><span>v{plugin.version}</span><p>{plugin.change_note || "未填写变更说明"}</p></article>)}</div> : <p className="center-empty">暂无系统插件。个人插件可在「发现」中查看。</p>}
      </section>
      {pluginCenterAdapter ? (
        <PluginCenter adapter={pluginCenterAdapter} projects={projects.map((project) => project.id)} projectLabels={Object.fromEntries(projects.map((project) => [project.id, project.name]))} onCreateProject={createProject} onAuthRequired={onAuthRequired} authenticated={authenticated} projectDraft={projectDraft} />
      ) : (
        <p className="center-empty">插件中心初始化中…</p>
      )}
    </div>
  );
}
