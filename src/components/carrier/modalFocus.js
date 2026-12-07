/** Blurs any focused descendant before closing a modal or opening a Select menu inside one. */
export function blurActiveElement() {
  if (typeof document !== "undefined" && typeof document.activeElement?.blur === "function") {
    document.activeElement.blur();
  }
}
