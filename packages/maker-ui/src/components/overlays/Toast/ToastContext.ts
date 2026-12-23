import { createContext, useContext } from 'react';
import type { ToastApi } from './Toast.types';

export const ToastContext = createContext<ToastApi | null>(null);

/** Shows saved / failed messages; needs a `ToastProvider` above. */
export function useToast(): ToastApi {
  const api = useContext(ToastContext);
  if (!api) {
    throw new Error('useToast needs a <ToastProvider> above it.');
  }
  return api;
}
