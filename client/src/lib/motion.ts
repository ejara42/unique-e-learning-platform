import * as FramerMotion from 'framer-motion';

let nativeUseReducedMotion: (() => boolean | null) | null = null;
try {
  const candidate = (FramerMotion as any).useReducedMotion;
  if (typeof candidate === 'function') {
    nativeUseReducedMotion = candidate;
  }
} catch {
  // Partial framer-motion test mocks (e.g., proxy mocks omitting useReducedMotion) fall back safely.
  nativeUseReducedMotion = null;
}

/**
 * Safely reads prefers-reduced-motion using framer-motion when exported cleanly,
 * with automatic matchMedia fallback so partial test mocks never throw.
 */
export function useSafeReducedMotion(): boolean {
  if (nativeUseReducedMotion) {
    return Boolean(nativeUseReducedMotion());
  }
  if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }
  return false;
}
