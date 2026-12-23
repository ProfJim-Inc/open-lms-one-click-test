import { useId } from 'react';
import type { ElementType, JSX } from 'react';
import type { ShellLayout, ShellNavEntry, ShellNavGroup } from './AppShell.types';
import { NavLink } from './NavLink';
import { NavSection } from './NavSection';
import { isNavSection } from './shellModel';
import { GroupBlock, GroupLabel, GroupList, GroupSeparator, NavRoot } from './SideNav.styles';

// From this many places the rail spreads them over its height; a few would stand too far apart.
const SPREAD_FROM = 6;

interface NavTargets {
  activeKey?: string;
  linkComponent: ElementType;
  onNavigate?: () => void;
  /** Name of a section flyout's close button. */
  closeLabel: string;
}

export interface SideNavProps extends NavTargets {
  groups: readonly ShellNavGroup[];
  /** `rail` draws the icon column; anything else the full list. */
  layout: ShellLayout;
  label: string;
}

interface EntryProps extends NavTargets {
  entry: ShellNavEntry;
  layout: 'rail' | 'full';
}

/** A page link, or a section of pages (keyed by layout so a resize starts it fresh). */
function NavEntry({ entry, layout, activeKey, closeLabel, ...targets }: EntryProps) {
  if (isNavSection(entry)) {
    const props = { section: entry, layout, activeKey, closeLabel, ...targets };
    return <NavSection key={layout} {...props} />;
  }
  return <NavLink item={entry} active={entry.key === activeKey} {...targets} />;
}

interface GroupProps extends NavTargets {
  group: ShellNavGroup;
  first: boolean;
  layout: 'rail' | 'full';
}

function NavGroup({ group, first, ...targets }: GroupProps): JSX.Element {
  const headingId = useId();
  const labelled = Boolean(group.label);
  return (
    <GroupBlock>
      {first ? null : <GroupSeparator aria-hidden="true" data-labelled={labelled} />}
      {labelled ? <GroupLabel id={headingId}>{group.label}</GroupLabel> : null}
      <GroupList
        aria-labelledby={labelled ? headingId : undefined}
        data-spread={group.items.length >= SPREAD_FROM || undefined}
      >
        {group.items.map((entry) => (
          <li key={entry.key}>
            <NavEntry entry={entry} {...targets} />
          </li>
        ))}
      </GroupList>
    </GroupBlock>
  );
}

/** The primary nav: grouped destinations, full list or icon rail. */
export function SideNav({ groups, layout, label, ...targets }: SideNavProps): JSX.Element {
  const shape = layout === 'rail' ? 'rail' : 'full';
  return (
    <NavRoot aria-label={label} data-layout={shape}>
      {groups.map((group, index) => (
        <NavGroup key={group.key} group={group} first={index === 0} layout={shape} {...targets} />
      ))}
    </NavRoot>
  );
}
