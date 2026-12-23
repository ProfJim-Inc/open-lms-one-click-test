import Portal from '@mui/material/Portal';
import { useId, useRef } from 'react';
import type { JSX } from 'react';
import type { PresenceState } from '../../internal';
import { Scrim } from '../shared/overlay.styles';
import { OverlayContent, overlayAria } from '../shared/OverlayContent';
import { useOverlayLayer } from '../shared/useOverlayLayer';
import { useOverlayMotion } from '../shared/useOverlayMotion';
import { DrawerPanel, DrawerRoot } from './Drawer.styles';
import type { DrawerProps } from './Drawer.types';

interface LayerProps extends DrawerProps {
  state: PresenceState;
  motion: 'reduced' | undefined;
}

function DrawerLayer(props: LayerProps): JSX.Element {
  const { side = 'right', width = 'md', modal = true, busy = false, description } = props;
  const panel = useRef<HTMLDivElement>(null);
  const baseId = useId();
  const request = useOverlayLayer({ ...props, panel, busy, modal });
  return (
    <DrawerRoot data-state={props.state} data-motion={props.motion} data-modal={modal}>
      {modal ? (
        <Scrim data-overlay-scrim aria-hidden="true" onClick={() => request('scrim')} />
      ) : null}
      <DrawerPanel
        ref={panel}
        role="dialog"
        aria-modal={modal || undefined}
        {...overlayAria(baseId, description, busy)}
        tabIndex={-1}
        side={side}
        width={width}
        data-side={side}
        data-width={width}
        className={props.className}
      >
        <OverlayContent {...props} baseId={baseId} busy={busy} onClose={() => request('close')} />
      </DrawerPanel>
    </DrawerRoot>
  );
}

/** Maker side panel (v14 `.drawer`): modal by default, or non-modal beside the page. */
export function Drawer(props: DrawerProps): JSX.Element | null {
  const { state, motion } = useOverlayMotion(props.open);
  if (state === 'closed') {
    return null;
  }
  return (
    <Portal>
      <DrawerLayer {...props} state={state} motion={motion} />
    </Portal>
  );
}
