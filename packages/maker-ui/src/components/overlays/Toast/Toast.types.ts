import type { ReactNode } from 'react';

export type ToastTone = 'success' | 'error' | 'info';

export interface ToastAction {
  label: string;
  onAction: () => void;
}

export interface ToastOptions {
  message: ReactNode;
  /** success (default) and info are polite; error is assertive. */
  tone?: ToastTone;
  /** One follow-up, such as "Undo" or "Retry"; clicking it also dismisses the toast. */
  action?: ToastAction;
  /** ms before it dismisses itself; null keeps it until closed. Defaults: 5000, or 8000 with an action or an error. */
  duration?: number | null;
}

export interface ToastItem {
  id: string;
  message: ReactNode;
  tone: ToastTone;
  action?: ToastAction;
  duration: number | null;
}

export interface ToastApi {
  /** Shows a toast and returns its id. */
  show: (options: ToastOptions) => string;
  success: (message: ReactNode, options?: Omit<ToastOptions, 'message' | 'tone'>) => string;
  error: (message: ReactNode, options?: Omit<ToastOptions, 'message' | 'tone'>) => string;
  dismiss: (id: string) => void;
}

export interface ToastProviderProps {
  children: ReactNode;
  /** Most toasts on screen; the oldest goes first. Defaults to 3. */
  max?: number;
  /** Corner the stack sits in. Defaults to bottom-start (v14 `.flags`). */
  placement?: 'bottom-start' | 'bottom-end';
  /** Distance from the side edge in px, such as the nav rail width plus a gap. Defaults to 24. */
  inset?: number;
  /** Accessible name of each toast's close button. Defaults to "Dismiss". */
  dismissLabel?: string;
}
