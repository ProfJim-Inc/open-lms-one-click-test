import { useEffect, useRef, useState } from 'react';
import type { ElementType, JSX } from 'react';
import { CrumbAction, CrumbItem, CrumbList, CrumbSeparator, CrumbText } from './Breadcrumbs.styles';
import type { BreadcrumbItem, BreadcrumbsLabels, BreadcrumbsProps } from './Breadcrumbs.types';
import { MAX_CRUMBS, visibleCrumbs } from './crumbsModel';
import type { CrumbSlot } from './crumbsModel';
import { ChevronRightIcon } from '../../../icons';

export const defaultBreadcrumbsLabels: BreadcrumbsLabels = {
  nav: 'Breadcrumb',
  expand: (hidden) => `Show ${hidden} more`,
};

interface CrumbProps {
  item: BreadcrumbItem;
  current: boolean;
  linkComponent: ElementType;
  focusRef?: (node: HTMLElement | null) => void;
}

function Crumb({ item, current, linkComponent, focusRef }: CrumbProps): JSX.Element {
  const { label, href, onClick } = item;
  if (current || (!href && !onClick)) {
    return (
      <CrumbText ref={focusRef} title={label} aria-current={current ? 'page' : undefined}>
        {label}
      </CrumbText>
    );
  }
  const target = href ? { as: linkComponent, href } : { as: 'button' as const, type: 'button' };
  return (
    <CrumbAction {...target} ref={focusRef} title={label} onClick={onClick}>
      {label}
    </CrumbAction>
  );
}

interface Expand {
  expanded: boolean;
  expand: () => void;
  revealed: (node: HTMLElement | null) => void;
}

/** Reveals the collapsed middle in place; focus moves to the first revealed crumb. */
function useExpand(): Expand {
  const [expanded, setExpanded] = useState(false);
  const pending = useRef(false);
  const node = useRef<HTMLElement | null>(null);
  useEffect(() => {
    if (expanded && pending.current) {
      pending.current = false;
      node.current?.focus();
    }
  }, [expanded]);
  const expand = (): void => {
    pending.current = true;
    setExpanded(true);
  };
  const revealed = (next: HTMLElement | null): void => {
    node.current = next;
  };
  return { expanded, expand, revealed };
}

interface SlotProps {
  slot: CrumbSlot;
  items: readonly BreadcrumbItem[];
  labels: BreadcrumbsLabels;
  linkComponent: ElementType;
  expand: () => void;
  revealed: (node: HTMLElement | null) => void;
}

function Slot({ slot, items, labels, linkComponent, expand, revealed }: SlotProps): JSX.Element {
  if (slot.kind === 'collapse') {
    const name = labels.expand(slot.hidden);
    return (
      <CrumbAction as="button" type="button" aria-label={name} title={name} onClick={expand}>
        …
      </CrumbAction>
    );
  }
  return (
    <Crumb
      item={items[slot.index] as BreadcrumbItem}
      current={slot.index === items.length - 1}
      linkComponent={linkComponent}
      focusRef={slot.index === 1 ? revealed : undefined}
    />
  );
}

function slotKey(slot: CrumbSlot, items: readonly BreadcrumbItem[]): string {
  return slot.kind === 'item' ? (items[slot.index]?.key ?? String(slot.index)) : 'collapse';
}

/** Maker breadcrumb trail: links or buttons, chevron separators, current page last. */
export function Breadcrumbs(props: BreadcrumbsProps): JSX.Element {
  const { items, maxItems = MAX_CRUMBS, linkComponent = 'a', labels: custom, ...nav } = props;
  const labels = { ...defaultBreadcrumbsLabels, ...custom };
  const { expanded, expand, revealed } = useExpand();
  const shared = { items, labels, linkComponent, expand, revealed };
  return (
    <nav {...nav} aria-label={labels.nav}>
      <CrumbList>
        {visibleCrumbs(items.length, expanded, maxItems).map((slot, position) => (
          <CrumbItem key={slotKey(slot, items)}>
            {position > 0 ? (
              <CrumbSeparator aria-hidden="true">
                <ChevronRightIcon size={14} />
              </CrumbSeparator>
            ) : null}
            <Slot slot={slot} {...shared} />
          </CrumbItem>
        ))}
      </CrumbList>
    </nav>
  );
}
