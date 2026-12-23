import { useId } from 'react';
import type { ElementType, JSX, MouseEvent, RefObject } from 'react';
import { CloseIcon } from '../../../icons';
import { useMotionReduced } from '../../../motion/shared/MotionPreference';
import { IconButton } from '../../actions';
import type { ShellNavItem, ShellNavSection } from './AppShell.types';
import { FlyoutHead, FlyoutLink, FlyoutPanel, FlyoutTile } from './NavSection.styles';

export interface SectionFlyoutProps {
  id: string;
  section: ShellNavSection;
  activeKey?: string;
  linkComponent: ElementType;
  closeLabel: string;
  panelRef: RefObject<HTMLElement | null>;
  /** Closes; `refocus` returns focus to the trigger. */
  onClose: (refocus?: boolean) => void;
  /** Runs after a page is chosen. */
  onNavigate?: () => void;
}

interface DestinationProps {
  item: ShellNavItem;
  active: boolean;
  linkComponent: ElementType;
  onChoose: () => void;
}

/** v14 `.dest`: tile, name and a one-line description, linking to the page. */
function Destination({ item, active, linkComponent, onChoose }: DestinationProps): JSX.Element {
  const descriptionId = useId();
  const onClick = (event: MouseEvent<HTMLElement>): void => {
    item.onClick?.(event);
    onChoose();
  };
  return (
    <FlyoutLink
      as={linkComponent}
      href={item.href}
      aria-current={active ? 'page' : undefined}
      aria-describedby={item.description ? descriptionId : undefined}
      onClick={onClick}
    >
      <FlyoutTile aria-hidden="true">{item.icon}</FlyoutTile>
      <span>
        <b>{item.label}</b>
        {item.description ? (
          <small id={descriptionId} aria-hidden="true">
            {item.description}
          </small>
        ) : null}
      </span>
    </FlyoutLink>
  );
}

/** v14 flyout: a section's pages on paper beside the rail, with a close button. */
export function SectionFlyout(props: SectionFlyoutProps): JSX.Element {
  const { id, section, activeKey, linkComponent, closeLabel, panelRef, onClose, onNavigate } =
    props;
  const headingId = useId();
  const reduced = useMotionReduced();
  const choose = (): void => {
    onClose();
    onNavigate?.();
  };
  return (
    <FlyoutPanel
      ref={panelRef as RefObject<HTMLElement>}
      id={id}
      aria-labelledby={headingId}
      data-section-flyout=""
      data-motion={reduced ? 'reduced' : undefined}
    >
      <FlyoutHead>
        <h2 id={headingId}>{section.label}</h2>
        <IconButton aria-label={closeLabel} onClick={() => onClose(true)}>
          <CloseIcon size={18} />
        </IconButton>
      </FlyoutHead>
      {section.items.map((item) => (
        <Destination
          key={item.key}
          item={item}
          active={item.key === activeKey}
          linkComponent={linkComponent}
          onChoose={choose}
        />
      ))}
    </FlyoutPanel>
  );
}
