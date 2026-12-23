import { useEffect, useRef } from 'react';
import type { JSX, KeyboardEvent, ReactNode } from 'react';
import { FieldAffix, FieldBox, FieldInput } from '../../internal';
import { SearchBody, SearchFoot, SearchHead } from './SearchPanel.styles';
import { SearchIcon } from '../../../icons';

export interface SearchPanelProps {
  /** Search field name and placeholder stem. */
  label: string;
  query: string;
  onQuery: (query: string) => void;
  onKeyDown: (event: KeyboardEvent<HTMLInputElement>) => void;
  listId: string;
  /** Id of the highlighted option. */
  activeDescendant?: string;
  /** Results area: a listbox or a state note. */
  children: ReactNode;
  footer: ReactNode;
}

/** Search field on top, results, then a footer; the field takes focus when the panel opens. */
export function SearchPanel(props: SearchPanelProps): JSX.Element {
  const { label, query, onQuery, onKeyDown, listId, activeDescendant, children, footer } = props;
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => input.current?.focus({ preventScroll: true }), []);
  return (
    <>
      <SearchHead>
        <FieldBox size="sm">
          <FieldAffix aria-hidden="true">
            <SearchIcon />
          </FieldAffix>
          <FieldInput
            ref={input}
            type="text"
            role="combobox"
            aria-label={label}
            aria-expanded="true"
            aria-controls={listId}
            aria-autocomplete="list"
            aria-activedescendant={activeDescendant}
            autoComplete="off"
            placeholder={`${label}…`}
            value={query}
            onChange={(event) => onQuery(event.target.value)}
            onKeyDown={onKeyDown}
          />
        </FieldBox>
      </SearchHead>
      <SearchBody>{children}</SearchBody>
      <SearchFoot>{footer}</SearchFoot>
    </>
  );
}
