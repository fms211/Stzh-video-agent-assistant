"use client";

import { useLayoutEffect, useRef, type ReactNode } from "react";
import { useCompositionGuard } from "@/app/hooks/useCompositionGuard";

type Props = {
  children: ReactNode;
  className: string;
  label?: string;
  labelledBy?: string;
  describedBy?: string;
  busy?: boolean;
  role?: "dialog" | "alertdialog";
  onClose: () => void;
};

/** Native modality isolates the page and owns nested-menu focus without restyling it. */
export function ModalDialog({ children, className, label, labelledBy, describedBy, busy = false, role = "dialog", onClose }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const composition = useCompositionGuard();
  const outsidePress = useRef(false);
  useLayoutEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    dialog.showModal();
    const motionOff = window.matchMedia("(prefers-reduced-motion: reduce)").matches ||
      document.documentElement.dataset.reducedMotion === "true";
    const panel = dialog.querySelector<HTMLElement>(".workspace-auth-overlay__panel,.studio-memory-panel,.pc-stepper__panel,.pc-drawer") ?? dialog;
    const entry = !motionOff && !dialog.classList.contains("gallery-preview")
      ? panel.animate?.([{ opacity:.55, translate:"0 8px" },{ opacity:1, translate:"0 0" }],{duration:180,easing:"cubic-bezier(.2,.8,.2,1)"})
      : null;
    return () => {
      entry?.cancel();
      dialog.close();
      // Parent and confirmation dialogs can unmount in the same commit. Restore
      // focus after every native close has finished, ignoring removed triggers.
      queueMicrotask(() => {
        if (previous?.isConnected && previous.getClientRects().length) previous.focus({ preventScroll: true });
      });
    };
  }, []);

  return <dialog {...composition.handlers} ref={ref} className={className} aria-label={label} aria-labelledby={labelledBy} aria-describedby={describedBy}
    role={role} aria-modal="true" aria-busy={busy || undefined} tabIndex={-1}
    onCancel={event => { event.preventDefault(); event.stopPropagation(); if (!busy && !composition.composing.current) onClose(); }}
    onPointerDown={event => { outsidePress.current = event.target === event.currentTarget; }}
    onClick={event => {
      if (!busy && outsidePress.current && event.target === event.currentTarget) onClose();
      outsidePress.current = false;
    }}
    onKeyDown={event => {
      // Native CloseWatcher cancel events can become non-cancelable after
      // repeated Escape requests. Own the keyboard default before it closes
      // a still-mounted dialog; nested menus keep their first Escape.
      if (event.defaultPrevented) return;
      if (event.key === "Escape") {
        const layer = (event.target as HTMLElement | null)?.closest('dialog, [role="dialog"], [role="menu"], [role="listbox"]');
        // React Aria overlays may dismiss from a document-level listener.
        // Do not stop their Escape before that listener sees it.
        if (layer && layer !== event.currentTarget) return;
        event.preventDefault(); event.stopPropagation();
        if (!busy && !composition.composing.current) onClose();
        return;
      }
      if (event.key !== "Tab") return;
      // A nested native dialog must not enter its parent's custom Tab handler.
      event.stopPropagation();
      const items = Array.from(event.currentTarget.querySelectorAll<HTMLElement>(
        'button, input:not([type="hidden"]), select, textarea, a[href], summary, [contenteditable="true"], [tabindex]',
      )).filter(node => node.tabIndex >= 0 && !node.matches(":disabled") && node.getClientRects().length > 0 && !node.closest('[inert], [aria-hidden="true"]'));
      const first = items[0], last = items.at(-1);
      if (!first) { event.preventDefault(); ref.current?.focus(); return; }
      if (event.shiftKey && (document.activeElement === first || document.activeElement === ref.current)) {
        event.preventDefault(); last?.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault(); first.focus();
      }
    }}>
    {children}
  </dialog>;
}
