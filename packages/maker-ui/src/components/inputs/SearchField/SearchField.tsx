import { useRef } from 'react';
import type { JSX, KeyboardEvent, RefObject } from 'react';
import { FieldAffix, FieldBox, mergeRefs } from '../../internal';
import { ClearButton, SearchInput } from './SearchField.styles';
import type { SearchFieldProps } from './SearchField.types';
import { useSearchValue } from './useSearchValue';
import type { SearchValue } from './useSearchValue';
import { CloseIcon, SearchIcon } from '../../../icons';

interface SearchActions {
  search: SearchValue;
  input: RefObject<HTMLInputElement | null>;
  onSearch?: (value: string) => void;
  onClear?: () => void;
  onKeyDown?: (event: KeyboardEvent<HTMLInputElement>) => void;
}

function useSearchActions({ search, input, onSearch, onClear, onKeyDown }: SearchActions) {
  const clear = (): void => {
    search.commit('');
    onClear?.();
    input.current?.focus();
  };
  const keyDown = (event: KeyboardEvent<HTMLInputElement>): void => {
    onKeyDown?.(event);
    if (event.key === 'Enter') {
      onSearch?.(search.text);
    }
    if (event.key === 'Escape' && search.text !== '') {
      event.stopPropagation();
      clear();
    }
  };
  return { clear, keyDown };
}

/** Maker search box: icon, clear button when non-empty, Escape clears, Enter searches. */
export function SearchField({
  value,
  defaultValue,
  onChange,
  debounceMs,
  onSearch,
  onClear,
  onKeyDown,
  clearLabel = 'Clear search',
  size = 'sm',
  className,
  ref,
  ...input
}: SearchFieldProps): JSX.Element {
  const own = useRef<HTMLInputElement>(null);
  const search = useSearchValue({ value, defaultValue, onChange, debounceMs });
  const actions = useSearchActions({ search, input: own, onSearch, onClear, onKeyDown });
  return (
    <FieldBox size={size} className={className} data-disabled={input.disabled || undefined}>
      <FieldAffix>
        <SearchIcon />
      </FieldAffix>
      <SearchInput
        {...input}
        ref={mergeRefs(own, ref)}
        type="search"
        value={search.text}
        onChange={(event) => search.type(event.target.value)}
        onKeyDown={actions.keyDown}
      />
      {search.text !== '' && !input.disabled ? (
        <ClearButton type="button" aria-label={clearLabel} onClick={actions.clear}>
          <CloseIcon />
        </ClearButton>
      ) : null}
    </FieldBox>
  );
}
