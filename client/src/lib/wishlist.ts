import { useCallback, useEffect, useState } from 'react';

const WISHLIST_STORAGE_KEY = 'edusphere_wishlist';
const WISHLIST_EVENT = 'edusphere:wishlist-updated';

export function readWishlistIds(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(WISHLIST_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === 'string') : [];
  } catch {
    return [];
  }
}

export function writeWishlistIds(ids: string[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(WISHLIST_STORAGE_KEY, JSON.stringify(ids));
    window.dispatchEvent(new CustomEvent(WISHLIST_EVENT, { detail: ids }));
  } catch {
    // Ignore storage quota or private browsing errors
  }
}

export function useWishlist() {
  const [wishlistIds, setWishlistIds] = useState<string[]>(() => readWishlistIds());

  useEffect(() => {
    const sync = () => setWishlistIds(readWishlistIds());
    const onCustom = (event: Event) => {
      const custom = event as CustomEvent<string[]>;
      if (Array.isArray(custom.detail)) {
        setWishlistIds(custom.detail);
      } else {
        sync();
      }
    };
    window.addEventListener('storage', sync);
    window.addEventListener(WISHLIST_EVENT, onCustom);
    return () => {
      window.removeEventListener('storage', sync);
      window.removeEventListener(WISHLIST_EVENT, onCustom);
    };
  }, []);

  const toggleWishlist = useCallback((courseId: string) => {
    const current = readWishlistIds();
    const next = current.includes(courseId)
      ? current.filter((id) => id !== courseId)
      : [...current, courseId];
    setWishlistIds(next);
    writeWishlistIds(next);
    return next.includes(courseId);
  }, []);

  const isWishlisted = useCallback(
    (courseId?: string | null) => Boolean(courseId && wishlistIds.includes(courseId)),
    [wishlistIds]
  );

  return { wishlistIds, toggleWishlist, isWishlisted };
}
