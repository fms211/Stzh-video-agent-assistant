import { mountOrbit } from "./orbit.js";

const one = selector => document.querySelector(selector);
const all = selector => [...document.querySelectorAll(selector)];
const hero = one(".hero");
const mast = one("#mast");
const menu = one("#nav-toggle");
const nav = one("#nav-links");

function setMenu(open) {
  mast.classList.toggle("menu-open", open);
  menu.setAttribute("aria-expanded", String(open));
  menu.setAttribute("aria-label", open ? "收起导航" : "展开导航");
}
menu.addEventListener("click", event => {
  const opening = menu.getAttribute("aria-expanded") !== "true";
  setMenu(opening);
  if (opening && event.detail === 0) nav.querySelector("a").focus({ preventScroll: true });
});
mast.addEventListener("focusout", event => {
  if (!mast.contains(event.relatedTarget)) setMenu(false);
});
document.addEventListener("click", event => {
  if (!mast.contains(event.target) || event.target.closest("a")) setMenu(false);
});
document.addEventListener("keydown", event => {
  if (event.key === "Escape" && mast.classList.contains("menu-open")) {
    setMenu(false);
    menu.focus();
  }
});
matchMedia("(max-width:850px)").addEventListener("change", () => setMenu(false));
const anchors = [...nav.querySelectorAll('a[href^="#"]')];
const destinations = anchors.map(link => one(link.hash));
function markPosition() {
  mast.classList.toggle("scrolled", scrollY > 12);
  const bottom = scrollY + innerHeight >= document.documentElement.scrollHeight - 4;
  const active = bottom ? destinations.length - 1 :
    destinations.findLastIndex(element => element.getBoundingClientRect().top < innerHeight * .35);
  anchors.forEach((link, index) => {
    if (index === active) link.setAttribute("aria-current", "location");
    else link.removeAttribute("aria-current");
  });
}
window.addEventListener("scroll", markPosition, { passive: true });
markPosition();

function tabs(list, change) {
  const buttons = [...list.querySelectorAll('[role="tab"]')];
  let current = 0;
  function select(index, focus = false) {
    current = (index + buttons.length) % buttons.length;
    buttons.forEach((button, i) => {
      button.setAttribute("aria-selected", String(i === current));
      button.tabIndex = i === current ? 0 : -1;
    });
    const button = buttons[current];
    const panel = document.getElementById(button.getAttribute("aria-controls"));
    panel.setAttribute("aria-labelledby", button.id);
    change(button, panel);
    if (focus) button.focus();
  }
  buttons.forEach((button, index) => {
    button.addEventListener("click", () => select(index));
    button.addEventListener("keydown", event => {
      const next = { ArrowLeft: index - 1, ArrowRight: index + 1, Home: 0, End: buttons.length - 1 };
      if (!Object.hasOwn(next, event.key)) return;
      event.preventDefault();
      select(next[event.key], true);
    });
  });
  return direction => select(current + direction);
}

const gallery = {
  workshop: ["创意工坊的会话、创作输入框与项目上下文", "左边找回会话，中央写下想法，右边核对参考素材与创作参数。"],
  storyboard: ["灯塔入夜的三镜分镜表", "逐镜检查画面、运镜与时长，还可以回看每一步的处理记录。"],
  tasks: ["任务队列、生成进度与右侧的任务详情", "按状态筛选任务，核对原始指令和返回结果。"]
};
const lightbox = one("#lightbox");
const screen = one("#screenshot");
const large = one("#large-screen");
function updateLarge() {
  large.src = screen.src;
  large.alt = screen.alt;
  one(".dialog-content").scrollTo(0, 0);
}
const switchScreen = tabs(one(".showcase .tabs"), tab => {
  const name = tab.dataset.screen;
  const [description, note] = gallery[name];
  screen.src = "images/" + name + ".jpg";
  screen.alt = description;
  one("#screen-note").textContent = note;
  one("#lightbox-title").textContent = tab.textContent;
  one("#expand").setAttribute("aria-label", "放大" + tab.textContent + "截图");
  if (lightbox.open) updateLarge();
});
one("#expand").addEventListener("click", () => {
  updateLarge();
  lightbox.showModal();
});
one("#close").addEventListener("click", () => lightbox.close());
one("#previous-screen").addEventListener("click", () => switchScreen(-1));
one("#next-screen").addEventListener("click", () => switchScreen(1));
lightbox.addEventListener("keydown", event => {
  if (event.target.classList.contains("dialog-content")) return;
  if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
  event.preventDefault();
  switchScreen(event.key === "ArrowLeft" ? -1 : 1);
});
lightbox.addEventListener("click", event => {
  if (event.target === lightbox) lightbox.close();
});

// The example is intentionally local: switching modes never submits a generation task.
const shots = [
  {
    from: 0, to: 3, label: "潮水与礁石", alt: "海水冲过礁石，白色灯塔立在暮色中",
    title: "开场 · 低机位慢推", text: "镜头贴近银蓝色的潮水向前推进。白色灯塔出现在右侧，天边还留着最后一线暖光。"
  },
  {
    from: 3, to: 5, label: "灯束亮起", alt: "入夜的灯室亮起，一道金光穿过海雾",
    title: "转折 · 顺着光束左摇", text: "切到灯室近景。菲涅尔透镜亮起，光束横穿薄雾。镜头顺着光的方向缓慢左摇。"
  },
  {
    from: 5, to: 8, label: "归船入港", alt: "灯光扫过归船，远处港口亮起点点灯火",
    title: "收尾 · 拉远至全景", text: "让光束落到归船的白色船舱上。视野拉开，岸上的灯火逐渐清晰，最后停在海湾全景。"
  }
];

const styles = [
  ["电影写实", "保留海水的冷蓝和礁石的湿润质感。用单一的琥珀色灯束带动视线，克制高光，让海岸暗部仍有细节。"],
  ["水彩", "用群青晕染海面，纸白留给翻起的浪。灯塔和小船只画轮廓，让浅金色的光在潮湿的纸面自然散开。"],
  ["复古胶片", "像一次旧港口的 16mm 旅行记录。海面略偏青，灯室带轻微暖色光晕，保留细颗粒与低反差的暮色。"]
];
const workflow = [
  ["定主题", "提取创作约束", "海岸灯塔，从日落到入夜。全片 8 秒、三个镜头、一束光。优先保留潮水、灯室和归船。"],
  ["拆镜头", "分配镜头时长", "用 3 秒建立海岸环境，2 秒给亮灯特写，最后 3 秒拉远到海湾。把第一次亮灯放在第 3 秒。"],
  ["查衔接", "检查光线连续性", "剪辑点落在光束经过画面边缘的一刻。下一个镜头从同一束暖光开始，再露出归船与港口。"]
];
const people = [
  ["导演", "让灯光承担叙事", "先让观众看见还没亮的灯塔。等潮水退去，灯室才点亮。最后用归船解释这束光在等谁。"],
  ["摄影", "用冷暖关系引导视线", "海面保留深蓝，灯室使用暖金。拍近景时让光束擦过左侧边缘，为切换到海湾远景留出空间。"],
  ["剪辑", "把三个镜头连成一次呼吸", "从浪峰切到灯室的亮点，再从光束切到船舱的反光。最后半秒停住，让港口灯火完整入画。"]
];
const modes = {
  coze: { title: "把想法拆成三个镜头", hint: "选中一格分镜，查看它的画面和运镜设计。", options: [], action: "复制分镜表" },
  assistant: { title: "调整画面风格", hint: "选择一种风格，比较同一镜头的提示词写法。", options: styles, action: "复制提示词" },
  workflow: { title: "沿着步骤推敲分镜", hint: "逐步检查创意约束、节奏分配和镜头衔接。", options: workflow, action: "复制步骤结果" },
  team: { title: "听听不同角色的意见", hint: "切换主创角色，查看他们各自关注的细节。", options: people, action: "复制协作建议" }
};

const frames = all(".timeline button");
const reel = one(".reel");
const play = one("#play");
const options = one(".options");
let mode = "coze";
let selected = 0;
let choice = 0;
let elapsed = 0;
let running = false;
let startTime = 0;
let animation = 0;
let copyTimeout = 0;
let contentId = 0;

function present() {
  const shot = shots[selected];
  let { title, text } = shot;
  if (mode === "assistant") {
    title = styles[choice][0] + " · " + shot.label;
    text = shot.alt + "。" + styles[choice][1];
  } else if (mode !== "coze") {
    [, title, text] = modes[mode].options[choice];
  }
  contentId++;
  clearTimeout(copyTimeout);
  one("#copy-text").hidden = true;
  one("#copy-status").textContent = "";
  one("#result-title").textContent = title;
  one("#result-text").textContent = text;
}

function frame(index) {
  selected = index;
  one("#exposure").style.objectPosition = "50% " + index * 50 + "%";
  one("#exposure").alt = shots[index].alt;
  one("#location").textContent = shots[index].label;
  frames.forEach((button, i) => button.setAttribute("aria-pressed", String(i === index)));
  if (mode === "coze" || mode === "assistant") present();
}

function seek(seconds) {
  elapsed = Math.min(8, seconds);
  const index = elapsed < 3 ? 0 : elapsed < 5 ? 1 : 2;
  if (index !== selected) frame(index);
  const time = "00:0" + Math.floor(elapsed) + " / 00:08";
  if (one("#counter").textContent !== time) one("#counter").textContent = time;
  reel.style.setProperty("--progress", String(elapsed / 8));
}

function pause() {
  cancelAnimationFrame(animation);
  running = false;
  play.classList.remove("playing");
  play.setAttribute("aria-label", elapsed >= 8 ? "重播八秒分镜" : "播放八秒分镜");
}

function tick(now) {
  if (!running) return;
  seek(Math.max(0, now - startTime) / 1000);
  if (elapsed >= 8) pause();
  else animation = requestAnimationFrame(tick);
}
play.addEventListener("click", () => {
  if (running) return pause();
  if (elapsed >= 8) seek(0);
  startTime = performance.now() - elapsed * 1000;
  running = true;
  play.classList.add("playing");
  play.setAttribute("aria-label", "暂停分镜");
  animation = requestAnimationFrame(tick);
});
frames.forEach((button, i) => button.addEventListener("click", () => {
  seek(shots[i].from);
  pause();
}));
document.addEventListener("visibilitychange", () => { if (document.hidden) pause(); });
new IntersectionObserver(([entry]) => { if (!entry.isIntersecting) pause(); }).observe(reel);

function choose(i) {
  choice = i;
  [...options.children].forEach((button, j) => button.setAttribute("aria-pressed", String(i === j)));
  if (mode === "team" || mode === "workflow") {
    seek(shots[i].from);
    pause();
  }
  present();
}
tabs(one(".modes-tabs"), (button, panel) => {
  pause();
  mode = button.dataset.mode;
  const data = modes[mode];
  one("#mode-title").textContent = data.title;
  one("#mode-hint").textContent = data.hint;
  one("#copy span").textContent = data.action;
  options.replaceChildren(...data.options.map(([label], i) => {
    const option = document.createElement("button");
    option.type = "button";
    option.textContent = label;
    option.addEventListener("click", () => choose(i));
    return option;
  }));
  choose(0);
  if (matchMedia("(max-width: 850px)").matches) {
    button.parentElement.scrollIntoView({ block: "start" });
  }
  panel.classList.remove("intro-select");
  requestAnimationFrame(() => panel.classList.add("intro-select"));
});

one("#copy").addEventListener("click", async () => {
  const text = mode === "coze"
    ? shots.map(s => s.from + "–" + s.to + " 秒 · " + s.title + "\n" + s.text).join("\n\n")
    : one("#result-title").textContent + "\n" + one("#result-text").textContent;
  const current = contentId;
  const field = one("#copy-text");
  const message = one("#copy-status");
  clearTimeout(copyTimeout);
  try {
    await navigator.clipboard.writeText(text);
    if (contentId !== current) return;
    field.hidden = true;
    message.textContent = "已复制";
    copyTimeout = setTimeout(() => { message.textContent = ""; }, 2200);
  } catch {
    if (contentId !== current) return;
    field.value = text;
    field.hidden = false;
    field.select();
    message.textContent = "请手动复制";
  }
});

mountOrbit(hero, one("#star"), one("#poster"), one("#motion"), one("#switch-star"));
