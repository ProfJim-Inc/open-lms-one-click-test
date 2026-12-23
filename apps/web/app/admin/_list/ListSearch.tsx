'use client';

import { SearchField } from '@open-lms/maker-ui';
import { useEffect, useId, useRef, useState, type JSX } from 'react';
import { VisuallyHidden } from '../_ui/parts';
import * as S from './styles';

// Pasted text can hold tabs and line breaks, which the API refuses; a space is what was meant.
const BREAKS = /[\s\p{Cc}]+/gu;

/** Shorter text matches too many rows of a big list to be worth asking for on every keystroke. */
export const MIN_AUTO_SEARCH = 3;
export const SEARCH_DELAY_MS = 300;

export interface ListSearchProps {
  /** The search the list shows, from the address. */
  query: string | null;
  /** Asks for a new search; null clears it. */
  onQuery: (query: string | null) => void;
  /** The field's accessible name, as "Search people by name or email". */
  label: string;
  placeholder: string;
  maxLength: number;
  /** The line on how the search works is kept for screen readers, and not drawn under the field. */
  spokenHint?: boolean;
}

/**
 * The field keeps its own text, so a slow answer to a search never eats a letter typed since.
 * It is drawn again when the search changed from outside (Back, Forward, "Clear search"),
 * keeping focus where it was.
 */
function useSearchBox({ query, onQuery }: Pick<ListSearchProps, 'query' | 'onQuery'>) {
  const searched = useRef(query ?? '');
  const input = useRef<HTMLInputElement>(null);
  const refocus = useRef(false);
  const [version, setVersion] = useState(0);
  const shown = query ?? '';
  useEffect(() => {
    if (shown !== searched.current) {
      searched.current = shown;
      refocus.current = document.activeElement === input.current;
      setVersion((current) => current + 1);
    }
  }, [shown]);
  useEffect(() => {
    if (refocus.current) {
      refocus.current = false;
      input.current?.focus();
    }
  }, [version]);
  const search = (text: string, typed: boolean): void => {
    const q = text.replace(BREAKS, ' ').trim();
    const tooShort = typed && q.length > 0 && q.length < MIN_AUTO_SEARCH;
    if (tooShort || q === searched.current) {
      return;
    }
    searched.current = q;
    onQuery(q === '' ? null : q);
  };
  return { input, version, shown, search };
}

/** A list's search field and its hint: searches as you type from three letters. */
export function ListSearch(props: ListSearchProps): JSX.Element {
  const { label, placeholder, maxLength, spokenHint = false } = props;
  const hintId = useId();
  const Hint = spokenHint ? VisuallyHidden : S.Hint;
  const { input, version, shown, search } = useSearchBox(props);
  return (
    <S.SearchBlock>
      <SearchField
        key={version}
        ref={input}
        size="lg"
        defaultValue={shown}
        debounceMs={SEARCH_DELAY_MS}
        maxLength={maxLength}
        placeholder={placeholder}
        aria-label={label}
        aria-describedby={hintId}
        onChange={(text) => search(text, true)}
        onSearch={(text) => search(text, false)}
      />
      <Hint id={hintId}>
        Searches as you type from {MIN_AUTO_SEARCH} letters. Press Enter to search with fewer.
      </Hint>
    </S.SearchBlock>
  );
}
