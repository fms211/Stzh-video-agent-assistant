export const FONT_CATALOG = [
  { id: "rounded", label: "资源圆体", source: "项目字库", family: "StzhUIRounded", url: "/fonts/typography/rounded.woff2", weight: "200 900", axes: '"ROND" 60' },
  { id: "misans", label: "MiSans", source: "项目字库", family: "StzhUIMiSans", url: "/fonts/typography/misans.ttf", weight: "150 700", axes: "normal" },
  { id: "wenkai", label: "霞鹜文楷屏幕版", source: "项目字库", family: "StzhUIWenKai", url: "/fonts/typography/wenkai.ttf", weight: "400", axes: "normal" },
  { id: "yahei", label: "微软雅黑", source: "本机字库", family: "StzhUIYahei", local: ["Microsoft YaHei", "微软雅黑"], weight: "400", axes: "normal" },
  { id: "kaiti", label: "楷体", source: "本机字库", family: "StzhUIKaiTi", local: ["KaiTi", "楷体"], weight: "400", axes: "normal" },
  { id: "songti", label: "宋体", source: "本机字库", family: "StzhUISimSun", local: ["SimSun", "宋体"], weight: "400", axes: "normal" },
] as const;

export type FontId = typeof FONT_CATALOG[number]["id"] | "default" | "local";
export type FontChoice = { id: FontId; name?: string };
export type TypographyRole = "heading" | "ui" | "prose";
export type TypographySettings = Record<TypographyRole, FontChoice>;
export const DEFAULT_TYPOGRAPHY: TypographySettings = { heading: { id: "default" }, ui: { id: "default" }, prose: { id: "default" } };
export const TYPOGRAPHY_PRESETS = {
  mixed: { heading: { id: "rounded" }, ui: { id: "rounded" }, prose: { id: "wenkai" } },
  soft: { heading: { id: "rounded" }, ui: { id: "rounded" }, prose: { id: "rounded" } },
  modern: { heading: { id: "misans" }, ui: { id: "misans" }, prose: { id: "misans" } },
} satisfies Record<string, TypographySettings>;

/** Static faces must use their real weight; never synthesize a missing bold face. */
export function typographyWeight(choice: FontChoice, requested: number): number {
  if (choice.id === "default") return requested;
  const descriptor = FONT_CATALOG.find(font => font.id === choice.id)?.weight ?? "400";
  const [minimum, maximum = minimum] = descriptor.split(" ").map(Number);
  return Math.min(maximum, Math.max(minimum, requested));
}
export function normalizeTypography(value: unknown): TypographySettings {
  const object = value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
  const choice = (value: unknown): FontChoice => {
    if (!value || typeof value !== "object") return { id: "default" };
    const source = value as Record<string, unknown>;
    if (source.id === "local") {
      const name = typeof source.name === "string" ? source.name.trim() : "";
      return name.length <= 128 && !/[\u0000-\u001f\u007f]/.test(name) ? { id: "local", name } : { id: "default" };
    }
    return source.id === "default" || FONT_CATALOG.some(font => font.id === source.id) ? { id: source.id as FontId } : { id: "default" };
  };
  return { heading: choice(object.heading), ui: choice(object.ui), prose: choice(object.prose) };
}
export const typographyKey = (owner: string) => `tszh:v2:${owner}:typography`;
export function readTypography(storage: Pick<Storage, "getItem">, owner: string): TypographySettings {
  try { return normalizeTypography(JSON.parse(storage.getItem(typographyKey(owner)) || "null")); }
  catch { return normalizeTypography(null); }
}
export function writeTypography(storage: Pick<Storage, "setItem">, owner: string, settings: TypographySettings) {
  if (Object.values(settings).some(choice => choice.id === "local" && !choice.name)) throw new Error("请先选择本机字体再保存");
  storage.setItem(typographyKey(owner), JSON.stringify(normalizeTypography(settings)));
}

export type LocalFontRecord = { family: string; fullName: string; postscriptName: string; style: string };
export async function enumerateLocalFontFamilies(windowObject: { isSecureContext: boolean; queryLocalFonts?: () => Promise<LocalFontRecord[]>; navigator?: Pick<Navigator, "permissions"> }): Promise<string[]> {
  if (!windowObject.isSecureContext || !windowObject.queryLocalFonts) throw new Error("此浏览器暂不支持读取本机字体。可使用项目字库或已有系统字体选项。");
  const fonts = await windowObject.queryLocalFonts();
  if (!fonts.length && windowObject.navigator?.permissions) {
    let permission: PermissionState | undefined;
    try { permission = (await windowObject.navigator.permissions.query({ name: "local-fonts" as PermissionName })).state; } catch { /* Some browsers expose no permission descriptor for local fonts. */ }
    if (permission === "denied") throw new DOMException("本机字体权限未获允许", "NotAllowedError");
  }
  return [...new Set(fonts.map(font => font.family.trim()).filter(name => name && name.length <= 128 && !/[\u0000-\u001f\u007f]/.test(name)))].sort((a, b) => a.localeCompare(b, "zh-CN"));
}
