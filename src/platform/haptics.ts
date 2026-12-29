import { isSoundMuted } from "@/lib/sound";

function prefersReducedMotion(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return false;
  }
  try {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch {
    return false;
  }
}

function vibrate(pattern: number | number[]): void {
  if (typeof navigator === "undefined" || typeof navigator.vibrate !== "function") {
    return;
  }
  if (prefersReducedMotion() || isSoundMuted()) {
    return;
  }
  try {
    navigator.vibrate(pattern);
  } catch {
    // ignore unsupported device haptic errors
  }
}

/**
 * Lightweight haptics seam ready to swap to @capacitor/haptics when packaged for Android.
 */
export const haptics = {
  light(): void {
    vibrate(14);
  },
  medium(): void {
    vibrate(24);
  },
  success(): void {
    vibrate([18, 40, 26]);
  },
  reveal(): void {
    vibrate([22, 35, 22, 35, 40]);
  },
  playfulMiss(): void {
    vibrate([35, 45, 20]);
  },
};
