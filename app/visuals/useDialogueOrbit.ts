"use client";

import { useLayoutEffect, useRef, type RefObject } from "react";
import type { CreativeWorkspaceMode } from "@/app/lib/appearance-types";
import { useVisualSettings } from "./StarSurface";

type Point = { x: number; y: number };
const middleX = (box: DOMRect) => box.left + box.width / 2;

// 只跟随对话窗口的布局。记录列表在窗口内滚动时不移动背景。
export function useDialogueOrbit(
  workspaceRef: RefObject<HTMLElement | null>,
  mode: CreativeWorkspaceMode,
  showingResearch: boolean,
) {
  const { particles, reduced, paused } = useVisualSettings();
  const position = useRef<Point | null>(null);

  useLayoutEffect(() => {
    const workspace = workspaceRef.current;
    if (!particles || !workspace || showingResearch) {
      position.current = null;
      return;
    }

    const column = workspace.querySelector<HTMLElement>(".cws-center");
    const scene = workspace.closest(".product-shell")?.querySelector<HTMLElement>(".product-shell__scene");
    const plane = scene?.querySelector<HTMLElement>(".product-shell__orbits");
    if (!column || !scene || !plane) return;

    const stage = mode === "coze" ? column.querySelector(".coze-dialogue-stage") : null;
    const surface = stage?.querySelector<HTMLElement>(".coze-dialogue-surface");
    // Activity 切换时，上一模式的 aria-hidden 可晚于新面板更新。按当前模式定位。
    const pane = column.querySelector(`[data-creative-pane="${mode}"]`);
    let target: Element = column;
    let destination: Point | null = null;
    let frameId = 0;

    const place = (point: Point) => {
      position.current = point;
      plane.style.translate = point.x.toFixed(2) + "px " + point.y.toFixed(2) + "px";
    };
    const move = (to: Point, trackingSurface: boolean) => {
      const direct = trackingSurface || reduced || paused || document.hidden || workspace.querySelector(".is-resizing");
      if (!direct && destination?.x === to.x && destination.y === to.y) return;
      destination = to;
      cancelAnimationFrame(frameId);
      const from = position.current;
      if (!from || direct || Math.hypot(to.x - from.x, to.y - from.y) < 0.5) {
        place(to);
        return;
      }

      // 从已显示的位置接续，单次长帧最多推进 40 ms，避免侧栏首次展开时越过整个过渡。
      place(from);
      const started = performance.now();
      let elapsed = 0;
      const advance = (now: number) => {
        elapsed = Math.max(0, Math.min(now - started, elapsed + 40));
        if (elapsed >= 240) {
          place(to);
          return;
        }
        const progress = 1 - (1 - elapsed / 240) ** 3;
        place({ x: from.x + (to.x - from.x) * progress, y: from.y + (to.y - from.y) * progress });
        frameId = requestAnimationFrame(advance);
      };
      frameId = requestAnimationFrame(advance);
    };

    const align = () => {
      // 展开中的对话框已有自己的动效。跟随它每帧的真实边界，避免背景提前到达终点。
      const phase = surface?.dataset.phase;
      const currentSurface = phase === "opening" || phase === "active" ? surface : null;
      const box = (currentSurface ?? target).getBoundingClientRect();
      if (!box.width || !box.height) return;
      // 工坊在屏幕中水平居中。扣除页面与模式切换时的临时横向位移。
      const origin = workspace.getBoundingClientRect();
      const center = !stage && pane && target !== column
        ? middleX(column.getBoundingClientRect()) + middleX(box) - middleX(pane.getBoundingClientRect())
        : middleX(box);
      const x = center - middleX(origin);
      const frame = scene.getBoundingClientRect();
      const y = box.top - frame.top + (box.height - frame.height) / 2;
      move({ x, y }, !!currentSurface);
    };

    const sizes = new ResizeObserver(align);
    const observeLayout = () => {
      sizes.disconnect();
      changes.disconnect();
      const assistant = pane?.querySelector(".studio-assistant");
      target = stage ?? assistant?.querySelector(".studio-chat") ?? column;
      const panels = column.parentElement?.children ?? [];
      for (const element of [scene, workspace, column, target, ...panels]) sizes.observe(element);

      if (surface) {
        sizes.observe(surface);
        changes.observe(surface, { attributes: true, attributeFilter: ["data-phase"] });
      }

      // 助手按需加载，工作流也会从表单切到对话。只观察两层容器，不订阅消息正文。
      if (pane && (mode === "assistant" || mode === "workflow")) {
        changes.observe(pane, { childList: true });
      }
      if (assistant) {
        changes.observe(assistant, { childList: true });
        for (const child of assistant.children) sizes.observe(child);
      }
      align();
    };
    const changes = new MutationObserver(observeLayout);
    observeLayout();

    return () => {
      cancelAnimationFrame(frameId);
      changes.disconnect();
      sizes.disconnect();
      plane.style.removeProperty("translate");
    };
  }, [workspaceRef, mode, showingResearch, particles, reduced, paused]);
}
