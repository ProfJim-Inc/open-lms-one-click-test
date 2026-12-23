import type { ToastItem, ToastOptions } from './Toast.types';

export const TOAST_MS = 5000;
export const TOAST_LONG_MS = 8000;

/** A toast from show() options, with the tone and duration defaults filled in. */
export function toToast(id: string, options: ToastOptions): ToastItem {
  const tone = options.tone ?? 'success';
  const long = tone === 'error' || options.action !== undefined;
  const fallback = long ? TOAST_LONG_MS : TOAST_MS;
  const duration = options.duration === undefined ? fallback : options.duration;
  return { id, message: options.message, tone, action: options.action, duration };
}

/** Adds a toast at the end; past `max`, the oldest ones go. */
export function addToast(list: readonly ToastItem[], toast: ToastItem, max: number): ToastItem[] {
  return [...list, toast].slice(-Math.max(1, max));
}

export function removeToast(list: readonly ToastItem[], id: string): ToastItem[] {
  return list.some((toast) => toast.id === id)
    ? list.filter((toast) => toast.id !== id)
    : [...list];
}

/** Errors go to the assertive region, the rest to the polite one. */
export function byPoliteness(list: readonly ToastItem[]): {
  assertive: ToastItem[];
  polite: ToastItem[];
} {
  return {
    assertive: list.filter((toast) => toast.tone === 'error'),
    polite: list.filter((toast) => toast.tone !== 'error'),
  };
}
