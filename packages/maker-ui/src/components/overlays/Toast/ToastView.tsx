import type { JSX } from 'react';
import { ToastActionButton, ToastCard, ToastClose, ToastMessage } from './Toast.styles';
import type { ToastItem } from './Toast.types';
import { useToastTimer } from './useToastTimer';
import { CheckCircleIcon, CloseIcon, ErrorIcon } from '../../../icons';

export interface ToastViewProps {
  toast: ToastItem;
  paused: boolean;
  dismissLabel: string;
  motion: 'reduced' | undefined;
  onDismiss: (id: string) => void;
}

/** One toast: icon, message, optional action, close; dismisses itself unless paused. */
export function ToastView({
  toast,
  paused,
  dismissLabel,
  motion,
  onDismiss,
}: ToastViewProps): JSX.Element {
  const dismiss = (): void => onDismiss(toast.id);
  useToastTimer(toast.duration, paused, dismiss);
  const act = (): void => {
    dismiss();
    toast.action?.onAction();
  };
  return (
    <ToastCard data-tone={toast.tone} data-motion={motion}>
      {toast.tone === 'error' ? <ErrorIcon size={18} /> : <CheckCircleIcon size={18} />}
      <ToastMessage>{toast.message}</ToastMessage>
      {toast.action ? (
        <ToastActionButton type="button" onClick={act}>
          {toast.action.label}
        </ToastActionButton>
      ) : null}
      <ToastClose type="button" aria-label={dismissLabel} onClick={dismiss}>
        <CloseIcon size={16} />
      </ToastClose>
    </ToastCard>
  );
}
