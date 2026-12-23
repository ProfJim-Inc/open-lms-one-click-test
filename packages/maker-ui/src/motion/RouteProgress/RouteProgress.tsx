import type { JSX } from 'react';
import { ProgressRoot, ProgressRun } from './RouteProgress.styles';
import { useDelayedPresence } from './useDelayedPresence';

export interface RouteProgressProps {
  /** A page change is waiting on the server. */
  pending: boolean;
  /** Announced while the bar shows ("Loading page"). */
  label: string;
  /** Wait this long before showing, so fast changes never flash it. Default 150. */
  showDelayMs?: number;
}

// Unmount after the CSS finish (160ms run to 100%) and fade (150ms) have both played.
const EXIT_MS = 320;

/** Maker's route loader: a 4px teal bar across the top while a page change waits. */
export function RouteProgress({
  pending,
  label,
  showDelayMs = 150,
}: RouteProgressProps): JSX.Element | null {
  const presence = useDelayedPresence(pending, showDelayMs, EXIT_MS);
  if (presence === 'hidden') {
    return null;
  }
  return (
    <ProgressRoot role="status" aria-live="polite" aria-label={label} data-presence={presence}>
      <ProgressRun />
    </ProgressRoot>
  );
}
