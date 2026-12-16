import { mkdirSync, copyFileSync, readFileSync, writeFileSync, readdirSync, lstatSync } from "node:fs";
import { join, posix, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import * as icons from "lucide-react";

const root = fileURLToPath(new URL("../", import.meta.url));
const output = join(root, "output/pages");
const repository = process.env.GITHUB_REPOSITORY || "fms211/Stzh-video-agent-assistant";
if (!/^[A-Za-z0-9-]+\/[A-Za-z0-9._-]+$/.test(repository)) throw new Error("Invalid repository name");
const [owner, project] = repository.split("/");
const repo = "https://github.com/" + repository;
const site = "https://" + owner.toLowerCase() + ".github.io/" + project + "/";
const { version } = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
if (!/^\d+\.\d+\.\d+$/.test(version)) throw new Error("Expected a patch version");

const { tag, videos } = JSON.parse(readFileSync(join(root, "docs/site/tours.json"), "utf8"));
if (!/^v\d+\.\d+\.\d+$/.test(tag) || videos.map(item => item.id).join(",") !== "workshop,coze") {
  throw new Error("Expected both walkthroughs and a pinned release tag");
}
const assets = {
  "workshop.zh-CN.vtt": "docs/site/workshop.zh-CN.vtt",
  "coze.zh-CN.vtt": "docs/site/coze.zh-CN.vtt",
  "watch.css": "docs/site/watch.css",
  "watch.js": "docs/site/watch.js",
  "images/workshop-tour.jpg": "docs/images/workshop-tour.jpg",
  "images/coze-tour.jpg": "docs/images/coze-tour.jpg",
  "studio.css": "docs/site/studio.css",
  "studio.js": "docs/site/studio.js",
  "orbit.js": "docs/site/orbit.js",
  "images/lighthouse.webp": "docs/site/lighthouse.webp",
  "images/workshop.jpg": "docs/images/workshop.jpg",
  "images/storyboard.jpg": "docs/images/storyboard.jpg",
  "images/tasks.jpg": "docs/images/tasks.jpg",
  "images/stzh.png": "public/icons/icon-192.png",
  "images/nebula.jpg": "public/visuals/nebula.jpg",
  "images/ember.jpg": "public/visuals/ember.jpg",
  "images/geist.woff2": "public/fonts/Geist-100.woff2",
  "visuals/star-shaders.js": "app/visuals/star-shaders.js",
  "licenses/geist-OFL.txt": "public/licenses/geist-OFL.txt",
  "licenses/lucide.txt": "node_modules/lucide-react/LICENSE"
};
const files = new Set([
  ...Object.keys(assets), "index.html", "visuals/star-renderer.js", "video-assets.json",
  ...videos.map(movie => "watch/" + movie.id + "/index.html")
]);
for (const dir of ["", "images", "visuals", "licenses", "watch", ...videos.map(movie => "watch/" + movie.id)]) {
  const path = join(output, dir);
  mkdirSync(path, { recursive: true });
  if (lstatSync(path).isSymbolicLink()) throw new Error("Check the generated site directory");
}
// Only publish explicitly selected assets. Never collect the repository or the app build.
for (const path of readdirSync(output, { recursive: true })) {
  const stat = lstatSync(join(output, path));
  if (!stat.isDirectory() && (!stat.isFile() || !files.has(path.replaceAll("\\", "/")))) {
    throw new Error("Unexpected file under output/pages: " + path);
  }
}
for (const [dest, source] of Object.entries(assets)) {
  copyFileSync(resolve(root, source), join(output, dest));
}
const code = readFileSync(join(root, "app/visuals/star-renderer.js"), "utf8");
const renderer = code.replace('from "./star-shaders"', 'from "./star-shaders.js"');
if (!renderer.includes('from "./star-shaders.js"')) throw new Error("Check the browser module import");
writeFileSync(join(output, "visuals/star-renderer.js"), renderer);

function page(template, dest, values) {
  const html = readFileSync(join(root, "docs/site", template), "utf8")
    .replace(/\{\{(\w+)\}\}/g, (_, name) => {
      if (!Object.hasOwn(values, name)) throw new Error("Missing template value: " + name);
      return values[name];
    })
    .replace(/\{\{icon:(\w+)\}\}/g, (_, name) => {
      if (!Object.hasOwn(icons, name)) throw new Error("Unknown Lucide icon: " + name);
      return renderToStaticMarkup(createElement(icons[name], { "aria-hidden": "true", focusable: false }));
    });
  if (html.includes("{{")) throw new Error("A template variable is missing");
  for (const [, url] of html.matchAll(/(?:src|href|poster)="([^"]+)"/g)) {
    if (url.startsWith("#") && html.includes('id="' + url.slice(1) + '"')) continue;
    if (url.startsWith("https://")) continue;
    const relative = posix.join(posix.dirname(dest), url.split("#")[0]);
    const target = relative.endsWith("/") ? posix.join(relative, "index.html") : relative;
    if (files.has(target) || (values.file && target === "media/" + values.file)) continue;
    throw new Error("Unresolved link in " + dest + ": " + url);
  }
  writeFileSync(join(output, dest), html);
}

function chapter([seconds, label], index, items) {
  if (!Number.isFinite(seconds) || (index ? seconds <= items[index - 1][0] : seconds !== 0)) {
    throw new Error("Expected ordered chapter positions beginning at zero");
  }
  const time = [Math.floor(seconds / 60), Math.floor(seconds % 60)]
    .map(value => String(value).padStart(2, "0")).join(":");
  return renderToStaticMarkup(createElement("li", null,
    createElement("button", { type: "button", "data-start": seconds },
      createElement("time", { dateTime: "PT" + seconds + "S" }, time), label)));
}

page("index.html", "index.html", { repo, site, version });
const media = videos.map(movie => {
  const { id, title, duration, summary, sha256, chapters } = movie;
  if (!/^[a-f0-9]{64}$/.test(sha256) || !chapters.length) throw new Error("Incomplete video: " + id);
  const other = videos.find(entry => entry.id !== id);
  const file = "stzh-" + id + "-tour.mp4";
  const download = repo + "/releases/download/" + tag + "/" + file;
  const route = "watch/" + id + "/";
  page("watch.html", route + "index.html", {
    site, id, title, summary, duration, file, download, count: chapters.length,
    chapters: chapters.map(chapter).join("\n"),
    otherId: other.id, otherTitle: other.title
  });
  return { file, sha256 };
});
writeFileSync(join(output, "video-assets.json"), JSON.stringify({ tag, media }, null, 2) + "\n");
console.log("Built", files.size, "files for", site, "v" + version);
