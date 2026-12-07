"use client";

import { useLayoutEffect, useRef } from "react";

/**
 * Blurs focus when it sits inside a MUI Dialog/Drawer so closing transitions never leave
 * a focused descendant inside an `aria-hidden="true"` modal root.
 */
export function blurActiveModalElement() {
  if (typeof document === "undefined") return;
  const active = document.activeElement;
  if (
    active &&
    active !== document.body &&
    typeof active.blur === "function" &&
    active.closest?.('[role="dialog"], .MuiModal-root, .MuiDrawer-root')
  ) {
    active.blur();
  }
}

/** Runs `blurActiveModalElement` synchronously in layout phase before MUI applies `aria-hidden`. */
export function useModalFocusGuard(open) {
  const wasOpenRef = useRef(false);
  useLayoutEffect(() => {
    if (wasOpenRef.current && !open) {
      blurActiveModalElement();
    }
    wasOpenRef.current = Boolean(open);
  }, [open]);
}
