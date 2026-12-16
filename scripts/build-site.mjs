import { mkdirSync, copyFileSync, readFileSync, writeFileSync, readdirSync, lstatSync } from "node:fs";
import { join, resolve } from "node:path";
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

const assets = {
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
const files = new Set([...Object.keys(assets), "index.html", "visuals/star-renderer.js"]);
for (const dir of ["", "images", "visuals", "licenses"]) {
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

const html = readFileSync(join(root, "docs/site/index.html"), "utf8")
  .replaceAll("{{version}}", version)
  .replaceAll("{{repo}}", repo)
  .replaceAll("{{site}}", site)
  .replace(/\{\{icon:(\w+)\}\}/g, (_, name) => {
    if (!Object.hasOwn(icons, name)) throw new Error("Unknown Lucide icon: " + name);
    return renderToStaticMarkup(createElement(icons[name], { "aria-hidden": "true", focusable: false }));
  });
if (html.includes("{{")) throw new Error("A template variable is missing");
for (const [, url] of html.matchAll(/(?:src|href)="([^"]+)"/g)) {
  if (url.startsWith("#") && html.includes('id="' + url.slice(1) + '"')) continue;
  if (url.startsWith("https://") || files.has(url)) continue;
  throw new Error("Unresolved site link: " + url);
}
writeFileSync(join(output, "index.html"), html);
console.log("Built", files.size, "files for", site, "v" + version);
