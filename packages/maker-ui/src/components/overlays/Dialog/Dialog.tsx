import Portal from '@mui/material/Portal';
import { useId, useRef } from 'react';
import type { JSX } from 'react';
import type { PresenceState } from '../../internal';
import { Scrim } from '../shared/overlay.styles';
import { OverlayContent, overlayAria } from '../shared/OverlayContent';
import { useOverlayLayer } from '../shared/useOverlayLayer';
import { useOverlayMotion } from '../shared/useOverlayMotion';
import { DialogFoot, DialogPanel, DialogRoot } from './Dialog.styles';
import type { DialogProps } from './Dialog.types';

interface LayerProps extends DialogProps {
  state: PresenceState;
  motion: 'reduced' | undefined;
}

function DialogLayer(props: LayerProps): JSX.Element {
  const { size = 'md', busy = false, phone = 'full' } = props;
  const panel = useRef<HTMLDivElement>(null);
  const baseId = useId();
  const request = useOverlayLayer({ ...props, panel, busy, modal: true });
  return (
    <DialogRoot data-state={props.state} data-motion={props.motion} data-phone={phone}>
      <Scrim data-overlay-scrim aria-hidden="true" onClick={() => request('scrim')} />
      <DialogPanel
        ref={panel}
        role={props.role ?? 'dialog'}
        aria-modal="true"
        {...overlayAria(baseId, props.description, busy)}
        tabIndex={-1}
        size={size}
        phone={phone}
        maxHeight={props.maxHeight}
        data-size={size}
        data-dividers={props.dividers || undefined}
        className={props.className}
      >
        <OverlayContent
          {...props}
          baseId={baseId}
          busy={busy}
          Foot={DialogFoot}
          onClose={() => request('close')}
        />
      </DialogPanel>
    </DialogRoot>
  );
}

/** Maker modal dialog (v14 `dialog` / `.pm-dialog`): focus trap, Escape, scrim, scroll lock. */
export function Dialog(props: DialogProps): JSX.Element | null {
  const { state, motion } = useOverlayMotion(props.open);
  if (state === 'closed') {
    return null;
  }
  return (
    <Portal>
      <DialogLayer {...props} state={state} motion={motion} />
    </Portal>
  );
}
