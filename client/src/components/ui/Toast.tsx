import React, { useEffect, useState } from 'react';
import { toast as sonnerToast } from 'sonner';

export type ToastTone = 'success' | 'error' | 'info' | 'warning';

export interface ToastMessage {
  id?: number;
  title: string;
  description?: string;
  tone?: ToastTone;
}

/**
 * Unified toast hook backed directly by `sonner`.
 * Dispatches notifications to the global `<Toaster />` without rendering duplicate custom overlays.
 */
export const useToast = (duration = 4200) => {
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const showToast = (message: ToastMessage | string, maybeTone?: ToastTone) => {
    const normalized: ToastMessage =
      typeof message === 'string'
        ? { title: message, tone: maybeTone || 'info' }
        : { ...message, tone: message.tone || 'info' };

    setToast(normalized);

    const opts = {
      description: normalized.description,
      duration,
    };

    switch (normalized.tone) {
      case 'success':
        sonnerToast.success(normalized.title, opts);
        break;
      case 'error':
        sonnerToast.error(normalized.title, opts);
        break;
      case 'warning':
        sonnerToast.warning(normalized.title, opts);
        break;
      case 'info':
      default:
        sonnerToast.info(normalized.title, opts);
        break;
    }
  };

  useEffect(() => {
    if (!toast) return;
    const timeout = window.setTimeout(() => setToast(null), duration);
    return () => window.clearTimeout(timeout);
  }, [toast, duration]);

  return {
    toast,
    showToast,
    dismissToast: () => {
      setToast(null);
      sonnerToast.dismiss();
    },
  };
};

/**
 * Legacy viewport slot retained for backward compatibility; rendering is handled by Sonner's `<Toaster />`.
 */
export const ToastViewport: React.FC<{ toast: ToastMessage | null; onDismiss?: () => void }> = () => null;
