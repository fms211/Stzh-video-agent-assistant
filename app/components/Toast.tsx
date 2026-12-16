"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { Check, Info, X } from "lucide-react";

type ToastItem = {
  id: number;
  message: string;
  type: "success" | "error" | "info";
  action?: { label: string; run: () => void };
};

const listeners = new Set<() => void>();
const empty: ToastItem[] = [];
let current = empty;
let sequence = 0;
function publish(next: ToastItem[]) {
  current = next;
  listeners.forEach(fn => fn());
}
function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
function notify(message: string, type: ToastItem["type"], action?: ToastItem["action"]) {
  const id = ++sequence;
  const prior = current.filter(item => item.message !== message || item.type !== type);
  publish([...prior.slice(-2), { id, message, type, action }]);
  return () => dismiss(id);
}
function dismiss(id: number) {
  if (current.some(item => item.id === id)) publish(current.filter(item => item.id !== id));
}
export const toast = {
  success: (msg: string) => { notify(msg, "success"); },
  error: (msg: string) => { notify(msg, "error"); },
  info: (msg: string) => { notify(msg, "info"); },
  action: (msg: string, label: string, run: () => void) => notify(msg, "info", { label, run }),
};

function Notice({ item }: { item: ToastItem }) {
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [background, setBackground] = useState(false);
  const remaining = useRef(item.action ? 8000 : 3200);
  useEffect(() => {
    const update = () => setBackground(document.hidden);
    document.addEventListener("visibilitychange", update);
    return () => document.removeEventListener("visibilitychange", update);
  }, []);
  useEffect(() => {
    if (hovered || focused || background || item.type === "error") return;
    const start=performance.now();
    const timeout=window.setTimeout(()=>dismiss(item.id), remaining.current);
    return () => {
      window.clearTimeout(timeout);
      remaining.current=Math.max(0, remaining.current - (performance.now()-start));
    };
  }, [hovered, focused, background, item.id, item.type]);
  const Icon = item.type==="success" ? Check : item.type==="info" ? Info : X;
  return <div className={"toast-item toast-"+item.type}
    onPointerEnter={()=>setHovered(true)} onPointerLeave={()=>setHovered(false)}
    onFocus={()=>setFocused(true)} onBlur={event=>{if(!event.currentTarget.contains(event.relatedTarget))setFocused(false);}}>
    <span className="toast-icon"><Icon aria-hidden size={16} /></span>
    <span className="toast-message" role={item.type==="error"?"alert":"status"}>{item.message}</span>
    {item.action && <button type="button" onClick={() => { dismiss(item.id); item.action?.run(); }}>{item.action.label}</button>}
    <button type="button" aria-label="关闭提示" onClick={() => dismiss(item.id)}><X size={16} /></button>
  </div>;
}

export default function ToastContainer() {
  const items = useSyncExternalStore(subscribe, () => current, () => empty);
  const [container, setContainer] = useState<HTMLElement | null>(null);
  const newest = items.at(-1)?.id;
  useEffect(() => {
    const clear=()=>publish(empty);
    window.addEventListener("tszh_data_owner_changed",clear);
    return () => window.removeEventListener("tszh_data_owner_changed",clear);
  }, []);
  useEffect(() => {
    if (!newest) return;
    // 只在新反馈到达时选择所在层，原页面的提示不会跳到随后打开的弹窗上。
    const dialog = document.activeElement?.closest<HTMLDialogElement>("dialog[open]") ??
      Array.from(document.querySelectorAll<HTMLDialogElement>("dialog[open]")).at(-1);
    const moveToPage = () => setContainer(document.body);
    const frame = requestAnimationFrame(() => setContainer(dialog?.isConnected && dialog.open ? dialog : document.body));
    dialog?.addEventListener("close", moveToPage);
    return () => {
      cancelAnimationFrame(frame);
      dialog?.removeEventListener("close", moveToPage);
    };
  }, [newest]);
  if (!items.length || !container?.isConnected) return null;
  return createPortal(<div className="toast-container" aria-label="操作提示">
    {items.map(item=><Notice key={item.id} item={item} />)}
  </div>,container);
}
