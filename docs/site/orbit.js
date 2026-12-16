import { createRenderer, sequence } from "./visuals/star-renderer.js";

export function mountOrbit(hero, canvas, poster, motion, cycle) {
  const sky = hero.querySelector("#sky");
  const pen = sky.getContext("2d");
  const layers = canvas.parentElement;
  const preferences = matchMedia("(prefers-reduced-motion: reduce)");
  const variants = ["数字意识", "星际奇点", "液态智能", "创意生命体"];
  const random = sequence(1739);
  const dust = Array.from({ length: 410 }, () => ({
    x: random(), y: random(), r: random() ** 3 * 1.22 + .28,
    delay: random() * Math.PI * 2, warmth: random() > .78,
  }));

  let renderer;
  let pending = 0;
  let active = true;
  let paused = preferences.matches;
  let time = 2.6;
  let last = 0;
  let variant = 3;
  let pulse = -2;
  let x = 0, y = 0, aimX = 0, aimY = 0;
  let width, height, d, cx, cy;
  let quality = 2;
  let lag = 0;

  function size() {
    const rect = hero.getBoundingClientRect();
    const bounds = layers.getBoundingClientRect();
    width = Math.round(rect.width);
    height = Math.round(rect.height);
    cx = bounds.left - rect.left + bounds.width / 2;
    cy = bounds.top - rect.top + bounds.height / 2;
    d = bounds.width / 2.46;
    const ratio = Math.min(1.6, devicePixelRatio);
    sky.width = Math.round(width * ratio);
    sky.height = Math.round(height * ratio);
    pen.setTransform(ratio, 0, 0, ratio, 0, 0);
    request();
  }

  function request() {
    if (active && !document.hidden && !pending) pending = requestAnimationFrame(render);
  }

  function drawBackdrop() {
    pen.clearRect(0, 0, width, height);
    for (const point of dust) {
      if (width < 720 && point.r < .59) continue;
      const drift = Math.cos(point.delay + time * .21) * 3;
      const px = point.x * width + drift + x * point.r * 4;
      const py = point.y * height + y * point.r * 4;
      pen.globalAlpha = (.32 + .17 * Math.sin(point.delay + time * .8))
        * (px < width * .47 && width >= 720 ? .48 : 1);
      pen.fillStyle = point.warmth ? "#ffddaf" : "#aacfff";
      pen.beginPath();
      pen.arc(px, py, point.r, 0, Math.PI * 2);
      pen.fill();
    }

    // A wide, dim orbit ties the shader's foreground rings to the surrounding sky.
    pen.save();
    pen.translate(cx, cy);
    pen.rotate(-.33 + .04 * y);
    for (const [radius, depth, tint, start] of [
      [1.15, .42, "111,177,255", .11],
      [1.38, .39, "255,189,108", 3.63],
    ]) {
      const rx = d * radius;
      const ry = rx * depth;
      const phase = start + time * (start < 1 ? .105 : -.077);
      pen.globalAlpha = 1;
      const band = pen.createLinearGradient(-rx, 0, rx, 0);
      band.addColorStop(0, "rgba(" + tint + ",.04)");
      band.addColorStop(.45, "rgba(" + tint + ",.12)");
      band.addColorStop(1, "rgba(" + tint + ",.31)");
      pen.beginPath();
      pen.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
      pen.strokeStyle = band;
      pen.lineWidth = .8;
      pen.stroke();
      const px = rx * Math.cos(phase), py = ry * Math.sin(phase);
      const spark = pen.createRadialGradient(px, py, 0, px, py, 21);
      spark.addColorStop(0, "rgba(255,255,255,.98)");
      spark.addColorStop(.08, "rgba(" + tint + ",.89)");
      spark.addColorStop(.25, "rgba(" + tint + ",.21)");
      spark.addColorStop(1, "rgba(" + tint + ",0)");
      pen.fillStyle = spark;
      pen.fillRect(px - 21, py - 21, 42, 42);
    }
    pen.restore();
  }

  function surface() {
    if (!renderer || (renderer.name === "Canvas 2D" && (variant === 3 || variant === 1))) {
      const image = variant === 1 ? "images/ember.jpg" : "images/nebula.jpg";
      if (poster.getAttribute("src") !== image) poster.src = image;
      layers.classList.remove("lit");
      canvas.hidden = true;
      return;
    }
    canvas.hidden = false;
    const age = time - pulse;
    renderer.paint({
      diameter: Math.max(80, d * 1.22),
      theme: variant, density: .87, quality, glow: 1.08, seed: 317,
      clock: time, x, y, foregroundRings: true, compact: 0, gather: 1,
      energy: Math.max(0, .32 - age * .5), burst: Math.min(1, age),
      shape: 0, fill: 0, glyphs: .49
    });
    layers.classList.add("lit");
  }

  function render(now) {
    pending = 0;
    if (!active || document.hidden) return;
    const step = quality === 0 ? 65 : 32;
    if (!paused && last && now - last < step) return request();
    if (last && !paused) {
      const elapsed = now - last;
      lag = elapsed > 100 ? lag + 1 : Math.max(0, lag - 1);
      if (lag > 4 && quality > 0) { quality--; lag = 0; }
      time += Math.min(.075, elapsed / 1000);
    }
    last = now;
    if (!paused) {
      x += (aimX - x) * .12;
      y += (aimY - y) * .12;
    }
    drawBackdrop();
    surface();
    if (!paused) request();
  }

  function setPaused(value) {
    paused = value;
    motion.classList.toggle("still", paused);
    motion.title = paused ? "播放星环动效" : "暂停星环动效";
    motion.setAttribute("aria-label", motion.title);
    last = 0;
    request();
  }
  function track(event) {
    if (paused || event.pointerType === "touch") return;
    const bounds = hero.getBoundingClientRect();
    aimX = Math.max(-1, Math.min(1, (event.clientX - bounds.left - cx) / d));
    aimY = Math.max(-1, Math.min(1, (event.clientY - bounds.top - cy) / d));
  }
  function prepare() {
    try { renderer = createRenderer(canvas); }
    catch { renderer = null; }
    request();
  }
  canvas.addEventListener("webglcontextlost", event => {
    event.preventDefault();
    renderer = null;
    variant = 3;
    cycle.querySelector("span").textContent = variants[variant];
    request();
  });
  canvas.addEventListener("webglcontextrestored", prepare);
  hero.addEventListener("pointermove", track, { passive: true });
  hero.addEventListener("pointerleave", () => { aimX = 0; aimY = 0; });
  cycle.addEventListener("click", () => {
    variant = renderer ? (variant + 1) % 4 : (variant === 3 ? 1 : 3);
    cycle.querySelector("span").textContent = variants[variant];
    pulse = paused ? -2 : time;
    request();
  });
  motion.addEventListener("click", () => setPaused(!paused));
  preferences.addEventListener("change", event => setPaused(event.matches));
  document.addEventListener("visibilitychange", () => { last = 0; request(); });
  new IntersectionObserver(([entry]) => {
    active = entry.isIntersecting;
    last = 0;
    request();
  }).observe(hero);
  new ResizeObserver(size).observe(hero);
  size();
  prepare();
  setPaused(paused);
  cycle.hidden = false;
}
