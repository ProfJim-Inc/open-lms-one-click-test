import { useId, useState } from 'react';
import type { ElementType, JSX, RefObject } from 'react';
import { ChevronDownIcon } from '../../../icons';
import type { ShellNavSection } from './AppShell.types';
import { NavLink } from './NavLink';
import { LinkLabel, LinkTile } from './NavLink.styles';
import { Chevron, SectionButton, SectionList } from './NavSection.styles';
import { SectionFlyout } from './SectionFlyout';
import { sectionHolds } from './shellModel';
import { useSectionFlyout } from './useSectionFlyout';

export interface NavSectionProps {
  section: ShellNavSection;
  /** `rail` opens a flyout beside the rail; `full` lists the pages under the row. */
  layout: 'rail' | 'full';
  activeKey?: string;
  linkComponent: ElementType;
  onNavigate?: () => void;
  /** Name of the flyout's close button. */
  closeLabel: string;
}

type SectionProps = Omit<NavSectionProps, 'layout'>;

interface TriggerProps {
  section: ShellNavSection;
  active: boolean;
  expanded: boolean;
  /** Id of the open flyout or page list; left off while closed. */
  controls?: string;
  onClick: () => void;
  buttonRef?: RefObject<HTMLButtonElement | null>;
}

/** The section's row or rail item: a disclosure button, marked while one of its pages is open. */
function SectionTrigger({ section, active, expanded, controls, onClick, buttonRef }: TriggerProps) {
  return (
    <SectionButton
      type="button"
      ref={buttonRef}
      aria-expanded={expanded}
      aria-controls={expanded ? controls : undefined}
      data-active={active || undefined}
      onClick={onClick}
    >
      <LinkTile aria-hidden="true">{section.icon}</LinkTile>
      <LinkLabel>{section.label}</LinkLabel>
      <Chevron aria-hidden="true" data-chevron="">
        <ChevronDownIcon size={16} />
      </Chevron>
    </SectionButton>
  );
}

function RailSection(props: SectionProps): JSX.Element {
  const flyout = useSectionFlyout();
  const id = `${useId()}-flyout`;
  return (
    <>
      <SectionTrigger
        section={props.section}
        active={sectionHolds(props.section, props.activeKey)}
        expanded={flyout.open}
        controls={id}
        onClick={flyout.toggle}
        buttonRef={flyout.triggerRef}
      />
      {flyout.open ? (
        <SectionFlyout {...props} id={id} panelRef={flyout.panelRef} onClose={flyout.close} />
      ) : null}
    </>
  );
}

function ListSection({ section, activeKey, ...targets }: Omit<SectionProps, 'closeLabel'>) {
  const holds = sectionHolds(section, activeKey);
  const [open, setOpen] = useState(holds);
  const id = `${useId()}-pages`;
  return (
    <>
      <SectionTrigger
        section={section}
        active={holds}
        expanded={open}
        controls={id}
        onClick={() => setOpen((was) => !was)}
      />
      {open ? (
        <SectionList id={id}>
          {section.items.map((item) => (
            <li key={item.key}>
              <NavLink item={item} active={item.key === activeKey} {...targets} />
            </li>
          ))}
        </SectionList>
      ) : null}
    </>
  );
}

/** A nav section: a flyout beside the rail, or its pages listed under the row. */
export function NavSection({ layout, closeLabel, ...props }: NavSectionProps): JSX.Element {
  if (layout === 'rail') {
    return <RailSection {...props} closeLabel={closeLabel} />;
  }
  return <ListSection {...props} />;
}
