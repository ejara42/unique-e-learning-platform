import { useLayoutEffect, useRef } from 'react';
import { useLocation, useNavigationType } from 'react-router-dom';

/**
 * Globally restores window scroll position on route transitions inside the router context.
 *
 * - Resets scroll to top (`y = 0`, `behavior: 'instant'` to bypass global CSS `scroll-behavior: smooth`)
 *   on initial mount and on forward/programmatic navigations (`PUSH` and `REPLACE`).
 * - Blurs footer/navbar trigger buttons on route changes so browser focus-scroll and scroll-anchoring
 *   cannot pull the viewport back down when lazy routes resolve.
 * - Preserves intentional anchor links (`location.hash`) by scrolling the target element into view.
 * - Preserves browser Back/Forward (`POP` after initial load) native scroll restoration.
 */
export function ScrollToTop(): null {
  const { pathname, hash } = useLocation();
  const navigationType = useNavigationType();
  const isInitialRenderRef = useRef(true);

  useLayoutEffect(() => {
    const isInitialRender = isInitialRenderRef.current;
    isInitialRenderRef.current = false;

    if (typeof window === 'undefined') return;

    if (hash) {
      const targetId = decodeURIComponent(hash.slice(1));
      const scrollToAnchor = () => {
        const element = document.getElementById(targetId);
        if (element) {
          element.scrollIntoView({ behavior: 'smooth', block: 'start' });
          return true;
        }
        return false;
      };

      if (!scrollToAnchor()) {
        const rafId = window.requestAnimationFrame(() => {
          scrollToAnchor();
        });
        return () => window.cancelAnimationFrame(rafId);
      }
      return;
    }

    if (!isInitialRender && navigationType === 'POP') {
      return;
    }

    const activeEl = document.activeElement;
    if (activeEl instanceof HTMLElement && activeEl.closest('footer, header')) {
      activeEl.blur();
    }

    const resetTop = () => {
      try {
        window.scrollTo({
          top: 0,
          left: 0,
          behavior: 'instant' as ScrollBehavior,
        });
      } catch {
        window.scrollTo(0, 0);
      }
    };

    resetTop();
    const rafId = window.requestAnimationFrame(() => {
      if (window.scrollY > 0) {
        resetTop();
      }
    });

    return () => window.cancelAnimationFrame(rafId);
  }, [pathname, hash, navigationType]);

  return null;
}

export default ScrollToTop;
