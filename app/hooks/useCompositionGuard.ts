"use client";

import { useRef, type FormEvent, type KeyboardEvent } from "react";
import { isCompositionKey } from "@/app/lib/input-composition";

/** Scope composition to a form/modal; Enter still reaches the native IME. */
export function useCompositionGuard() {
  const composing = useRef(false);
  return {
    composing,
    handlers: {
      onCompositionStartCapture: () => { composing.current = true; },
      onCompositionEndCapture: () => { composing.current = false; },
      onKeyDownCapture: (event: KeyboardEvent<HTMLElement>) => {
        if (!isCompositionKey(event, composing.current) || !["Enter", "Escape"].includes(event.key)) return;
        event.stopPropagation();
        // Native dialog cancellation is a default action, not a bubbling handler.
        if (event.key === "Escape") event.preventDefault();
      },
      onSubmitCapture: (event: FormEvent<HTMLElement>) => {
        if (!composing.current) return;
        event.preventDefault(); event.stopPropagation();
      },
    },
  };
}
