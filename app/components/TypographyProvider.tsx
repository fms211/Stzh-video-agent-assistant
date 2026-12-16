"use client";
import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useAuth } from "./AuthProvider";
import { currentDataOwner, ownerScope } from "@/app/lib/data-owner";
import { FONT_CATALOG, normalizeTypography, readTypography, writeTypography, typographyKey, typographyWeight, type FontChoice, type TypographySettings } from "@/app/lib/typography-settings";

type Resolution = { family: string; axes: string };
const fallback = 'var(--font-geist-sans), "PingFang SC", "Microsoft YaHei UI", "Microsoft YaHei", system-ui, sans-serif';
const cache = new Map<string, Promise<Resolution>>();
const ROOT_PROPERTIES = ["--font-ui", "--font-heading", "--font-prose", "--ui-font-axes", "--heading-font-axes", "--prose-font-axes", "--heading-font-weight", "--prose-emphasis-weight", "--weight-regular", "--weight-medium", "--weight-semibold", "--weight-bold"];
let localFontSerial = 0;
async function resolveFont(choice: FontChoice): Promise<Resolution> {
  if (choice.id === "default") return { family: fallback, axes: "normal" };
  if (choice.id === "local" && !choice.name) throw new Error("请先读取并选择本机字体，当前字体仍保留");
  const key = JSON.stringify(choice);
  if (!cache.has(key)) {
    const job = (async () => {
      const font = FONT_CATALOG.find(item => item.id === choice.id);
      const family = font?.family ?? `StzhLocalFont${++localFontSerial}`;
      const source = choice.id === "local" ? `local(${JSON.stringify(choice.name)})` : font && "url" in font ? `url(${JSON.stringify(font.url)})` : font && "local" in font ? font.local.map(name => `local(${JSON.stringify(name)})`).join(",") : "";
      if (!source) throw new Error("字体选择无效，请重新选择");
      const face = new FontFace(family, source, { weight: font?.weight ?? "400", display: "swap" });
      try { await face.load(); } catch { throw new Error(`${font?.label ?? choice.name}暂不可用，可能尚未安装或字体资源未加载。当前字体仍保留，可重试或另选。`); }
      document.fonts.add(face);
      return { family: `"${family}", "Microsoft YaHei UI", system-ui, sans-serif`, axes: font?.axes ?? "normal" };
    })();
    cache.set(key, job); void job.catch(() => cache.delete(key));
  }
  return cache.get(key)!;
}
type Context = { settings: TypographySettings; dirty: boolean; busy: boolean; error: string; preview: (settings: TypographySettings) => void; save: () => void; cancel: () => void; retry: () => void };
const TypographyContext = createContext<Context>({ settings: normalizeTypography(null), dirty: false, busy: false, error: "", preview: () => {}, save: () => {}, cancel: () => {}, retry: () => {} });
export const useTypography = () => useContext(TypographyContext);

export function TypographyProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const owner = user?.id ? `user:${user.id}` : "guest";
  const [owned, setOwned] = useState<{ owner: string; saved: TypographySettings; draft: TypographySettings | null }>({ owner, saved: normalizeTypography(null), draft: null });
  const settings = owned.owner === owner ? owned.draft ?? owned.saved : normalizeTypography(null);
  const dirty = owned.owner === owner && owned.draft !== null && JSON.stringify(owned.draft) !== JSON.stringify(owned.saved);
  const settingsKey = JSON.stringify(settings);
  const [status, setStatus] = useState({ owner, settingsKey: "", busy: true, error: "" });
  const [revision, setRevision] = useState(0);
  const epoch = useRef(0);
  useLayoutEffect(() => {
    const root = document.documentElement;
    ROOT_PROPERTIES.forEach(key => root.style.removeProperty(key));
    delete root.dataset.typographyManaged;
  }, [owner]);
  useEffect(() => {
    const refresh = () => { epoch.current++; setOwned({ owner, saved: readTypography(localStorage, owner), draft: null }); };
    refresh();
    const storage = (event: StorageEvent) => { if (event.key === typographyKey(owner)) refresh(); };
    window.addEventListener("storage", storage);return () => { epoch.current++; window.removeEventListener("storage", storage); };
  }, [owner]);
  useEffect(() => {
    const request = ++epoch.current;
    const current = () => request === epoch.current && ownerScope(currentDataOwner(localStorage)) === owner;
    const root = document.documentElement;
    if (owned.owner !== owner) return;
    setStatus({ owner, settingsKey, busy: true, error: "" });
    Promise.all([resolveFont(settings.ui), resolveFont(settings.heading), resolveFont(settings.prose)]).then(([ui, heading, prose]) => {
      if (!current()) return;
      root.style.setProperty("--font-ui", ui.family);
      root.style.setProperty("--font-heading", settings.heading.id === "default" ? "var(--font-ui)" : heading.family);
      root.style.setProperty("--font-prose", settings.prose.id === "default" ? "var(--font-ui)" : prose.family);
      root.style.setProperty("--ui-font-axes", ui.axes);
      root.style.setProperty("--heading-font-axes", settings.heading.id === "default" ? ui.axes : heading.axes);
      root.style.setProperty("--prose-font-axes", settings.prose.id === "default" ? ui.axes : prose.axes);
      const headingChoice = settings.heading.id === "default" ? settings.ui : settings.heading;
      const proseChoice = settings.prose.id === "default" ? settings.ui : settings.prose;
      root.style.setProperty("--heading-font-weight", String(typographyWeight(headingChoice, 600)));
      root.style.setProperty("--prose-emphasis-weight", String(typographyWeight(proseChoice, 600)));
      for (const [property, weight] of [["--weight-regular", 400], ["--weight-medium", 500], ["--weight-semibold", 600], ["--weight-bold", 700]] as const) {
        root.style.setProperty(property, String(typographyWeight(settings.ui, weight)));
      }
      root.dataset.typographyManaged = "true";
      setStatus({ owner, settingsKey, busy: false, error: "" });
    }).catch(error => { if (current()) setStatus({ owner, settingsKey, busy: false, error: error instanceof Error ? error.message : "字体加载失败" }); });
    return () => { epoch.current++; };
  }, [owner, owned.owner, settings, settingsKey, revision]);
  const preview = useCallback((next: TypographySettings) => setOwned(current => current.owner === owner ? { ...current, draft: normalizeTypography(next) } : current), [owner]);
  const cancel = useCallback(() => setOwned(current => current.owner === owner ? { ...current, draft: null } : current), [owner]);
  const save = useCallback(() => {
    if (owned.owner !== owner || ownerScope(currentDataOwner(localStorage)) !== owner) throw new Error("账户已切换，旧账户字体设置未保存");
    if (status.owner !== owner || status.settingsKey !== settingsKey || status.busy || status.error) throw new Error("请先等待字体加载成功再保存");
    writeTypography(localStorage, owner, settings);
    setOwned({ owner, saved: settings, draft: null });
  }, [owner, owned.owner, settings, settingsKey, status]);
  const value = useMemo(() => ({ settings, dirty, busy: status.owner === owner && status.settingsKey === settingsKey ? status.busy : true, error: status.owner === owner && status.settingsKey === settingsKey ? status.error : "", preview, save, cancel, retry: () => setRevision(value => value + 1) }), [settings, settingsKey, dirty, status, owner, preview, save, cancel]);
  return <TypographyContext.Provider value={value}>{children}</TypographyContext.Provider>;
}
