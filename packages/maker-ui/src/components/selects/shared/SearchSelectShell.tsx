import type { JSX, KeyboardEvent, ReactNode } from 'react';
import { describedBy } from '../../internal';
import { isComposing } from './listKeys';
import type { SelectBaseProps } from './base.types';
import { SearchPanel } from './SearchPanel';
import { searchPanelWidth } from './SearchPanel.styles';
import { SelectFrame, triggerLabelledBy } from './SelectFrame';
import { SelectPopover } from './SelectPopover';
import { SelectTrigger } from './SelectTrigger';
import type { SearchPopover } from './useSearchPopover';
import type { SelectCore } from './useSelectCore';

export interface SearchSelectShellProps {
  field: SelectBaseProps;
  core: SelectCore;
  search: SearchPopover;
  /** Chosen label, or null for the placeholder. */
  display: string | null;
  searchLabel: string;
  activeDescendant?: string;
  onQuery: (query: string) => void;
  onInputKeyDown: (event: KeyboardEvent<HTMLInputElement>) => void;
  /** Highlight to open on. */
  startIndex: () => number;
  body: ReactNode;
  footer: ReactNode;
}

function viewportWidth(): number {
  return typeof window === 'undefined'
    ? Infinity
    : document.documentElement.clientWidth || Infinity;
}

// Escape from any control in the panel (Retry, the pager) closes it; the search field handles its own first.
function closeOnEscape(event: KeyboardEvent<HTMLDivElement>, core: SelectCore): void {
  if (event.key !== 'Escape' || event.defaultPrevented || isComposing(event)) {
    return;
  }
  event.preventDefault();
  event.stopPropagation();
  core.hide(true);
}

// v14 names an unlabelled trigger "Name: value".
function unlabelledName(field: SelectBaseProps, display: string | null): string | undefined {
  const name = field['aria-label'];
  return name ? `${name}: ${display ?? field.placeholder ?? 'Choose'}` : undefined;
}

// A plain button named "label value"; it opens the panel, whose search field is the combobox.
function SearchTrigger({ field, core, search, display, startIndex }: SearchSelectShellProps) {
  const { ids } = core;
  const toggle = (): void => (core.open ? core.hide(true) : search.openAt(startIndex()));
  const handlers = field.readOnly ? {} : { onClick: toggle, onKeyDown: search.onTriggerKeyDown };
  return (
    <SelectTrigger
      {...handlers}
      ref={core.trigger}
      id={ids.trigger}
      size={field.size ?? 'md'}
      open={core.open}
      display={display}
      placeholder={field.placeholder ?? 'Choose'}
      error={field.error}
      disabled={field.disabled}
      readOnly={field.readOnly}
      active={field.active}
      aria-haspopup="listbox"
      aria-controls={core.open ? ids.list : undefined}
      aria-labelledby={field.label ? triggerLabelledBy(ids, true, true) : undefined}
      aria-label={field.label ? undefined : unlabelledName(field, display)}
      aria-describedby={describedBy(ids.trigger, field)}
    />
  );
}

/** Trigger plus a popover with search on top; shared by SearchSelect and RemoteSearchSelect. */
export function SearchSelectShell(props: SearchSelectShellProps): JSX.Element {
  const { field, core, search } = props;
  return (
    <SelectFrame {...field} id={core.ids.trigger} value={core.selected}>
      <SearchTrigger {...props} />
      <SelectPopover
        open={core.open}
        anchor={core.trigger}
        width={searchPanelWidth(core.anchorWidth, viewportWidth())}
        space={core.space}
        onKeyDown={(event) => closeOnEscape(event, core)}
        onDismiss={() => core.hide(false)}
        onBlur={search.onPanelBlur}
      >
        <SearchPanel
          label={props.searchLabel}
          query={search.query}
          onQuery={props.onQuery}
          onKeyDown={props.onInputKeyDown}
          listId={core.ids.list}
          activeDescendant={props.activeDescendant}
          footer={props.footer}
        >
          {props.body}
        </SearchPanel>
      </SelectPopover>
    </SelectFrame>
  );
}
