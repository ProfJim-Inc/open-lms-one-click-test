import type { JSX, ReactNode } from 'react';
import { IconButton } from '../../actions/IconButton';
import {
  OverlayDescription,
  OverlayEyebrow,
  OverlayHead,
  OverlayHeadActions,
  OverlayHeading,
  OverlayTitle,
} from './overlay.styles';
import { CloseIcon } from '../../../icons';

export interface OverlayHeaderProps {
  titleId: string;
  title: ReactNode;
  /** Small uppercase line above the title. */
  eyebrow?: ReactNode;
  descriptionId: string;
  description?: ReactNode;
  closeLabel: string;
  /** Controls beside the close button, such as a version picker. */
  actions?: ReactNode;
  /** Hides the close button (a confirm dialog closes through its own buttons). */
  hideClose?: boolean;
  busy?: boolean;
  onClose: () => void;
}

/** Title, optional description and the close button of a dialog or drawer. */
export function OverlayHeader(props: OverlayHeaderProps): JSX.Element {
  const { titleId, title, descriptionId, description, closeLabel, hideClose, busy } = props;
  return (
    <OverlayHead data-overlay="head">
      <OverlayHeading data-overlay="heading">
        {props.eyebrow ? <OverlayEyebrow>{props.eyebrow}</OverlayEyebrow> : null}
        <OverlayTitle id={titleId} data-overlay="title">
          {title}
        </OverlayTitle>
        {description ? (
          <OverlayDescription id={descriptionId} data-overlay="about">
            {description}
          </OverlayDescription>
        ) : null}
      </OverlayHeading>
      {props.actions ? (
        <OverlayHeadActions data-overlay="tools">{props.actions}</OverlayHeadActions>
      ) : null}
      {hideClose ? null : (
        <IconButton
          data-overlay="close"
          aria-label={closeLabel}
          disabled={busy}
          onClick={props.onClose}
        >
          <CloseIcon size={18} />
        </IconButton>
      )}
    </OverlayHead>
  );
}
