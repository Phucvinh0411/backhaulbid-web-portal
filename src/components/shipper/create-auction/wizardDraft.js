import { INITIAL_FORM_STATE } from "./mockData.js";
import { validateAuctionStep1, validateAuctionStep2 } from "./createAuctionValidation.js";

const DRAFT_STORAGE_KEY = "backhaulbid:create-auction-draft";
export const CREATE_AUCTION_PATH = "/shipper/bidding/create";

/** Clamps a persisted step index so users never resume past an unvalidated step. */
export function clampReachableStep(requestedStep, form) {
  const numeric = Number(requestedStep);
  if (!Number.isInteger(numeric) || numeric <= 0) return 0;
  if (validateAuctionStep1(form) !== null) return 0;
  if (numeric >= 2 && validateAuctionStep2(form) === null) return 2;
  return 1;
}

export function isPageReload() {
  if (typeof window === "undefined") return false;
  const entries = window.performance?.getEntriesByType?.("navigation");
  return Array.isArray(entries) && entries[0]?.type === "reload";
}

export function readWizardDraft(storage = typeof window !== "undefined" ? window.sessionStorage : null) {
  if (!storage) return null;
  try {
    const raw = storage.getItem(DRAFT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return null;
    const form = { ...INITIAL_FORM_STATE, ...(parsed.form || {}) };
    return {
      activeStep: clampReachableStep(parsed.activeStep, form),
      form,
    };
  } catch {
    return null;
  }
}

export function writeWizardDraft(
  draft,
  storage = typeof window !== "undefined" ? window.sessionStorage : null,
) {
  if (!storage) return;
  try {
    storage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(draft));
  } catch {
    // Ignore storage quota or private-mode restrictions.
  }
}

export function clearWizardDraft(storage = typeof window !== "undefined" ? window.sessionStorage : null) {
  if (!storage) return;
  try {
    storage.removeItem(DRAFT_STORAGE_KEY);
  } catch {
    // Ignore storage restrictions.
  }
}
