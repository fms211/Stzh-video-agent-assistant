"use client";
import { useEffect, useId, useRef, useState } from "react";
import { MaterialSelect } from "./MaterialSelect";
import { useTypography } from "./TypographyProvider";
import { DEFAULT_TYPOGRAPHY, FONT_CATALOG, TYPOGRAPHY_PRESETS, enumerateLocalFontFamilies, type FontChoice, type FontId, type LocalFontRecord, type TypographyRole } from "@/app/lib/typography-settings";

const ROLES = [{ id: "heading", label: "标题与小标题" }, { id: "ui", label: "菜单与表单文字" }, { id: "prose", label: "问答与长文正文" }] as const;
export default function TypographySettingsPanel() {
  const typography = useTypography(), id = useId();
  const [families, setFamilies] = useState<string[]>([]), [query, setQuery] = useState("");
  const [reading, setReading] = useState(false), [notice, setNotice] = useState("");
  const sequence = useRef(0);
  const readLock = useRef(false);
  useEffect(() => () => { sequence.current++; }, []);
  const update = (role: TypographyRole, choice: FontChoice) => { setNotice(""); typography.preview({ ...typography.settings, [role]: choice }); };
  const readLocal = async () => {
    if (readLock.current) return;
    readLock.current = true;
    const request = ++sequence.current; setReading(true); setNotice("");
    try {
      const list = await enumerateLocalFontFamilies(window as Window & { queryLocalFonts?: () => Promise<LocalFontRecord[]> });
      if (request !== sequence.current) return;
      setFamilies(list);setNotice(list.length ? `已读取${list.length}个字体家族，仅用于本机选择。` : "本机字体列表为空，可使用现有字体选项。");
    } catch (error) {
      if (request === sequence.current) setNotice(error instanceof Error && error.name === "NotAllowedError" ? "未获得本机字体权限，已有设置保持不变。你可以重新授权或选择其他字体。" : error instanceof Error ? error.message : "本机字体读取失败，请重试。");
    } finally { readLock.current = false; if (request === sequence.current) setReading(false); }
  };
  const names = families.filter(name => name.toLocaleLowerCase().includes(query.toLocaleLowerCase()));
  return <section className="typography-settings" aria-label="字体与排版设置">
    <h3>字体与排版</h3>
    <p>可以分别设置标题、界面和对话字体。保存后仅对本机当前账户生效。</p>
    <div className="typography-presets" aria-label="字体搭配预设">
      <button type="button" onClick={() => typography.preview(TYPOGRAPHY_PRESETS.mixed)}>圆润标题＋楷体正文</button>
      <button type="button" onClick={() => typography.preview(TYPOGRAPHY_PRESETS.soft)}>圆润统一</button>
      <button type="button" onClick={() => typography.preview(TYPOGRAPHY_PRESETS.modern)}>现代清晰</button>
    </div>
    {ROLES.map(role => <div className="typography-role" key={role.id}>
      <label htmlFor={`${id}-${role.id}`}>{role.label}</label>
      <MaterialSelect id={`${id}-${role.id}`} aria-label={`${role.label}字体`} value={typography.settings[role.id].id} onValueChange={value => update(role.id, { id: value as FontId, ...(value === "local" ? { name: typography.settings[role.id].name } : {}) })}>
        <option value="default">{role.id === "ui" ? "原默认字体" : "跟随界面字体"}</option>
        {FONT_CATALOG.map(font => <option key={font.id} value={font.id}>{font.label} · {font.source}</option>)}
        <option value="local">选择其他本机字体</option>
      </MaterialSelect>
      {typography.settings[role.id].id === "local" && <MaterialSelect aria-label={`${role.label}本机字体`} value={typography.settings[role.id].name ?? ""} onValueChange={name => update(role.id, { id: "local", name })}>
        <option value="">先读取本机字体，再选择</option>
        {typography.settings[role.id].name && !names.includes(typography.settings[role.id].name!) && <option value={typography.settings[role.id].name}>{typography.settings[role.id].name}（当前选择）</option>}
        {names.map(name => <option key={name} value={name}>{name}</option>)}
      </MaterialSelect>}
    </div>)}
    <div className="typography-local-tools"><button type="button" disabled={reading} onClick={() => void readLocal()}>{reading ? "正在读取" : "读取本机字体"}</button><label htmlFor={`${id}-search`}>搜索本机字体<input id={`${id}-search`} value={query} onChange={event => setQuery(event.target.value)} placeholder="输入字体家族名称" /></label></div>
    <small>读取本机字体需要浏览器授权，字体文件留在本机。也可直接选择项目字库。</small>
    <div className="typography-sample"><h4>圆润标题与清晰层级</h4><p>问答正文应该清晰、耐读。中文与 English、标点“说明”、画幅 16∶9 和长段落保持稳定布局。</p><code>{'const message = "代码仍使用等宽字体";'}</code></div>
    {typography.busy && <p role="status">正在加载所选字体，完成前保留当前字体。</p>}
    {typography.error && <div role="alert"><p>{typography.error}</p><button type="button" onClick={typography.retry}>重试字体加载</button></div>}
    {notice && <p role="status">{notice}</p>}
    <div className="typography-actions">
      <button type="button" onClick={() => typography.preview(DEFAULT_TYPOGRAPHY)}>恢复默认字体</button>
      <button type="button" disabled={!typography.dirty} onClick={() => { typography.cancel();setNotice("已取消字体调整，恢复最近保存的设置。"); }}>取消字体调整</button>
      <button type="button" className="cws-btn--primary" disabled={!typography.dirty || typography.busy || !!typography.error} onClick={() => { try { typography.save();setNotice("字体已保存到当前账号的本机设置。"); } catch(error) { setNotice(error instanceof Error ? error.message : "字体未保存，请重试。"); } }}>保存字体设置</button>
    </div>
  </section>;
}
