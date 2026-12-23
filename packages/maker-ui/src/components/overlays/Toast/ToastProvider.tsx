import Portal from '@mui/material/Portal';
import { useState } from 'react';
import type { CSSProperties, JSX } from 'react';
import { useMotionReduced } from '../../../motion/shared/MotionPreference';
import { ToastRegion, ToastStack } from './Toast.styles';
import type { ToastItem, ToastProviderProps } from './Toast.types';
import { ToastContext } from './ToastContext';
import { byPoliteness } from './toastModel';
import { ToastView } from './ToastView';
import { useToastList } from './useToastList';

interface StackProps extends Required<Omit<ToastProviderProps, 'children' | 'max'>> {
  toasts: readonly ToastItem[];
  onDismiss: (id: string) => void;
}

// Both live regions stay mounted so screen readers hear every toast added to them.
function Stack({ toasts, onDismiss, placement, inset, dismissLabel }: StackProps): JSX.Element {
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const motion = useMotionReduced() ? 'reduced' : undefined;
  const { assertive, polite } = byPoliteness(toasts);
  const view = (toast: ToastItem): JSX.Element => (
    <ToastView
      key={toast.id}
      toast={toast}
      paused={hovered || focused}
      dismissLabel={dismissLabel}
      motion={motion}
      onDismiss={onDismiss}
    />
  );
  return (
    <ToastStack
      data-placement={placement}
      style={{ '--maker-toast-inset': `${inset}px` } as CSSProperties}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocus={() => setFocused(true)}
      onBlur={(event) => setFocused(event.currentTarget.contains(event.relatedTarget))}
    >
      <ToastRegion role="alert">{assertive.map(view)}</ToastRegion>
      <ToastRegion role="status" aria-live="polite">
        {polite.map(view)}
      </ToastRegion>
    </ToastStack>
  );
}

/** Holds the toast stack for its subtree; read it with `useToast()`. */
export function ToastProvider(props: ToastProviderProps): JSX.Element {
  const {
    children,
    max = 3,
    placement = 'bottom-start',
    inset = 24,
    dismissLabel = 'Dismiss',
  } = props;
  const { toasts, api } = useToastList(max);
  return (
    <ToastContext.Provider value={api}>
      {children}
      <Portal>
        <Stack
          toasts={toasts}
          onDismiss={api.dismiss}
          placement={placement}
          inset={inset}
          dismissLabel={dismissLabel}
        />
      </Portal>
    </ToastContext.Provider>
  );
}
