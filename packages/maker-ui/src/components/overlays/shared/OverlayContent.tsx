import { useRef } from 'react';
import type { ComponentType, JSX, ReactNode } from 'react';
import { useOverflowing } from '../../data/shared/useOverflowing';
import { OverlayBody, OverlayFoot } from './overlay.styles';
import { OverlayHeader } from './OverlayHeader';

export interface OverlayContentProps {
  baseId: string;
  title: ReactNode;
  eyebrow?: ReactNode;
  description?: ReactNode;
  children?: ReactNode;
  actions?: ReactNode;
  /** Controls beside the close button. */
  headerActions?: ReactNode;
  closeLabel?: string;
  hideClose?: boolean;
  busy: boolean;
  onClose: () => void;
  /** Footer container; Dialog passes its phone-sheet variant. */
  Foot?: ComponentType<{ children: ReactNode; 'data-overlay'?: string }>;
}

/** aria-labelledby, aria-describedby and aria-busy for a dialog or drawer panel. */
export function overlayAria(baseId: string, description: ReactNode, busy: boolean) {
  return {
    'aria-labelledby': `${baseId}-title`,
    'aria-describedby': description ? `${baseId}-desc` : undefined,
    'aria-busy': busy || undefined,
  };
}

/** Header, scrolling body and footer of a dialog or drawer. */
export function OverlayContent(props: OverlayContentProps): JSX.Element {
  const { baseId, actions, Foot = OverlayFoot } = props;
  const body = useRef<HTMLDivElement>(null);
  // A body that scrolls is focusable, so keyboard users can scroll it (axe scrollable-region).
  const scrolls = useOverflowing(body, props.children);
  const focusable = scrolls
    ? { tabIndex: 0, role: 'region', 'aria-labelledby': `${baseId}-title` }
    : {};
  return (
    <>
      <OverlayHeader
        titleId={`${baseId}-title`}
        title={props.title}
        eyebrow={props.eyebrow}
        descriptionId={`${baseId}-desc`}
        description={props.description}
        actions={props.headerActions}
        closeLabel={props.closeLabel ?? 'Close'}
        hideClose={props.hideClose}
        busy={props.busy}
        onClose={props.onClose}
      />
      <OverlayBody
        ref={body}
        data-overlay="body"
        data-scrolls={scrolls || undefined}
        {...focusable}
      >
        {props.children}
      </OverlayBody>
      {actions ? <Foot data-overlay="foot">{actions}</Foot> : null}
    </>
  );
}
