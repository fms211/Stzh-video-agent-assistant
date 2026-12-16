import assert from "node:assert/strict";
import { createServer } from "node:http";
import { once } from "node:events";
import { readFile, readdir, mkdir } from "node:fs/promises";
import { extname, join } from "node:path";
import { chromium } from "playwright";

// Serve only the produced files, at the same subpath used by project Pages sites.
const root = "output/pages";
const shots = "output/site-check";
const repo = process.env.GITHUB_REPOSITORY || "fms211/Stzh-video-agent-assistant";
const prefix = "/" + repo.split("/")[1] + "/";
const { version } = JSON.parse(await readFile("package.json", "utf8"));
const types = { ".vtt": "text/vtt", ".js": "text/javascript", ".css": "text/css", ".html": "text/html",
  ".jpg": "image/jpeg", ".png": "image/png", ".webp": "image/webp", ".woff2": "font/woff2" };
const tours = JSON.parse(await readFile("docs/site/tours.json", "utf8"));
for (const file of ["README.md", "README.zh-CN.md"]) {
  const text = await readFile(file, "utf8");
  for (const { id } of tours.videos) {
    const player = "https://fms211.github.io/Stzh-video-agent-assistant/watch/" + id + "/";
    assert.ok(text.includes("](docs/images/" + id + "-tour.jpg)](" + player + ")"), file + " cover " + id);
    const download = "/releases/download/" + tours.tag + "/stzh-" + id + "-tour.mp4";
    assert.ok(text.includes(download), file + " MP4 " + id);
  }
}
const files = new Set((await readdir(root, { recursive: true })).map(name => name.replaceAll("\\", "/")));
await mkdir(shots, { recursive: true });
const server = createServer(async (request, response) => {
  const path = new URL(request.url, "http://localhost").pathname;
  const relative = path.slice(prefix.length);
  const name = relative.endsWith("/") || !relative ? relative + "index.html" : relative;
  const contentType = types[extname(name)];
  if (!path.startsWith(prefix) || !files.has(name) || !contentType) {
    response.writeHead(404).end();
    return;
  }
  try {
    const data = await readFile(join(root, name));
    response.writeHead(200, { "content-type": contentType }).end(data);
  } catch {
    response.writeHead(500).end();
  }
});
server.listen(0, "127.0.0.1");
await once(server, "listening");
const origin = "http://127.0.0.1:" + server.address().port;
let browser;

async function check(viewport, mobile) {
  const device = mobile ? "mobile" : "desktop";
  const context = await browser.newContext({
    viewport, isMobile: mobile, hasTouch: mobile, reducedMotion: "reduce", locale: "zh-CN"
  });
  const page = await context.newPage();
  page.setDefaultTimeout(12_000);
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  page.on("response", response => {
    if (response.status() >= 400) errors.push(response.status() + " " + response.url());
  });
  await context.route("**/*", route => {
    const url = new URL(route.request().url());
    if (url.origin === origin) return route.continue();
    errors.push("Unexpected request to " + url.origin);
    return route.abort();
  });
  const role = (kind, name) => page.getByRole(kind, { name, exact: true });
  const button = name => role("button", name);
  const tab = name => role("tab", name);
  const select = async (name, text) => {
    await tab(name).click();
    await role("tabpanel", name).getByText(text, { exact: true }).waitFor();
    assert.equal(await tab(name).getAttribute("aria-selected"), "true");
  };
  const dimensions = async () => {
    const { content, client } = await page.evaluate(() => ({
      content: document.documentElement.scrollWidth, client: document.documentElement.clientWidth
    }));
    assert.ok(content <= client + 1, device + " horizontal overflow: " + content + " > " + client);
  };
  const capture = async name => {
    await dimensions();
    await page.evaluate(() => document.fonts.ready.then(() => true));
    await page.screenshot({ path: join(shots, device + "-" + name + ".png"), animations: "disabled" });
  };
  const navigate = async name => {
    if (mobile) await button("展开导航").click();
    await role("link", name).click();
  };
  try {
    await page.goto(origin + prefix, { waitUntil: "load" });
    await button("创意生命体").waitFor();
    await button("播放星环动效").waitFor();
    await page.waitForFunction(() => document.querySelector("#star").width > 300 ||
      (document.querySelector("#star").hidden && document.querySelector("#poster").naturalWidth > 0));
    await capture("01-home");
    await button("播放星环动效").click();
    await button("暂停星环动效").click();
    await button("创意生命体").click();
    await page.getByRole("button", { name: /^(数字意识|星际奇点)$/ }).waitFor();

    if (mobile) {
      await button("展开导航").press("Enter");
      assert.ok(await role("link", "工坊实景").evaluate(el => document.activeElement === el));
      await page.keyboard.press("Escape");
      assert.ok(await button("展开导航").evaluate(el => document.activeElement === el));
    }
    await navigate("工坊实景");
    await tab("分镜对话").click();
    await page.locator("#screenshot").evaluate(img => img.decode());
    await capture("02-studio");
    await button("放大分镜对话截图").click();
    await role("dialog", "分镜对话").waitFor();
    await page.keyboard.press("ArrowRight");
    await role("dialog", "任务中心").waitFor();
    await page.locator("#large-screen").evaluate(img => img.decode());
    await capture("03-gallery");
    await page.keyboard.press("Escape");
    assert.ok(await button("放大任务中心截图").evaluate(el => document.activeElement === el));

    await navigate("创作模式");
    await page.locator("#exposure").evaluate(img => img.decode());
    await button("03–05s 灯束亮起").click();
    await page.getByText("转折 · 顺着光束左摇").waitFor();
    await capture("04-coze");
    await button("播放八秒分镜").click();
    await button("暂停分镜").click();
    await button("05–08s 归船入港").click();
    await button("播放八秒分镜").click();
    await button("重播八秒分镜").waitFor();
    assert.equal(await page.locator("#counter").innerText(), "00:08 / 00:08");
    await select("单助手", "调整画面风格");
    await button("水彩").click();
    await page.getByText("水彩 · 归船入港").waitFor();
    await page.locator("#result-text").scrollIntoViewIfNeeded();
    await capture("05-assistant");
    await button("复制提示词").click();
    await page.waitForFunction(() => document.querySelector("#copy-status").textContent.length > 0);
    const copied = await page.locator("#copy-status").innerText();
    if (copied !== "已复制") assert.match(await page.locator("#copy-text").inputValue(), /水彩/);
    await tab("单助手").press("ArrowRight");
    await role("tabpanel", "工作流").waitFor();
    await button("查衔接").click();
    await page.getByText("检查光线连续性").waitFor();
    await page.locator("#result-text").scrollIntoViewIfNeeded();
    await capture("06-workflow");
    await select("协作编排", "听听不同角色的意见");
    await button("摄影").click();
    await page.getByText("用冷暖关系引导视线").waitFor();
    assert.equal(await button("03–05s 灯束亮起").getAttribute("aria-pressed"), "true");
    await page.locator("#result-text").scrollIntoViewIfNeeded();
    await capture("07-team");

    await navigate("版本下载");
    const downloads = await page.locator(".downloads a").evaluateAll(list => list.map(a => a.href));
    const base = "https://github.com/" + repo;
    for (const style of ["source", "web"]) {
      assert.ok(downloads.includes(base + "/releases/download/v" + version + "/stzh-" + style + "-v" + version + ".zip"));
    }
    assert.ok(downloads.some(url => url.startsWith(base + "/blob/main/README.zh-CN.md")));
    await capture("08-download");
    for (const width of (mobile ? [320, 375, 430] : [768, 1024, 1366, 1920])) {
      await page.setViewportSize({ width, height: viewport.height });
      await dimensions();
    }
    await page.setViewportSize(viewport);
    // Original MP4s are attached after release. A visit must not download them automatically.
    for (const { id, title, chapters } of tours.videos) {
      await page.goto(origin + prefix + "watch/" + id + "/");
      await role("heading", title).waitFor();
      const video = page.locator("video");
      assert.equal(await video.getAttribute("preload"), "none");
      assert.equal(await video.getAttribute("src"), "../../media/stzh-" + id + "-tour.mp4");
      const download = base + "/releases/download/" + tours.tag + "/stzh-" + id + "-tour.mp4";
      assert.equal(await role("link", "下载 MP4").getAttribute("href"), download);
      const markers = page.locator(".chapter-list button");
      assert.deepEqual(await markers.evaluateAll(nodes => nodes.map(n => Number(n.dataset.start))), chapters.map(row => row[0]));
      await button("播放视频").waitFor();
      await capture("watch-" + id);
    }
    assert.deepEqual(errors, []);
    console.log(device, "navigation, screenshots, playback, modes, copy feedback, downloads, both video pages and width checks passed");
  } finally {
    await context.close();
  }
}

try {
  browser = await chromium.launch({ channel: process.platform === "win32" ? "msedge" : "chromium" });
  await check({ width: 1440, height: 900 }, false);
  await check({ width: 390, height: 844 }, true);
} finally {
  await browser?.close();
  server.close();
}
