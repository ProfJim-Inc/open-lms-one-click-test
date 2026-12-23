import { useCallback, useId, useMemo, useRef, useState } from 'react';
import type { ToastApi, ToastItem } from './Toast.types';
import { addToast, removeToast, toToast } from './toastModel';

/** The toasts on screen and the `useToast()` API that changes them. */
export function useToastList(max: number): { toasts: ToastItem[]; api: ToastApi } {
  const base = useId();
  const count = useRef(0);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const dismiss = useCallback((id: string) => setToasts((list) => removeToast(list, id)), []);
  const show = useCallback<ToastApi['show']>(
    (options) => {
      count.current += 1;
      const toast = toToast(`${base}-${count.current}`, options);
      setToasts((list) => addToast(list, toast, max));
      return toast.id;
    },
    [base, max],
  );
  const api = useMemo<ToastApi>(
    () => ({
      show,
      dismiss,
      success: (message, options) => show({ ...options, message, tone: 'success' }),
      error: (message, options) => show({ ...options, message, tone: 'error' }),
    }),
    [show, dismiss],
  );
  return { toasts, api };
}
