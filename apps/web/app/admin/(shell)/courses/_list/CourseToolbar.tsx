'use client';

import { MAX_SEARCH_LENGTH } from '@open-lms/contracts';
import { Button, Dialog, SearchField, SegmentedTabs, Select } from '@open-lms/maker-ui';
import { useEffect, useRef, useState, type JSX } from 'react';
import { LIST_COPY, LOOK_OPTIONS, STATUS_OPTIONS, TYPE_OPTIONS } from '../_copy/courses';
import { parseListState, withFilters, type Filters, type ListState } from './list-state';
import type { ListNavigation } from './navigation';
import * as S from './styles';

const ALL = 'all';

// The address parser is the one place that knows what the API accepts.
const read = (name: 'status' | 'type', value: string): Partial<Filters> =>
  ({ [name]: parseListState({ [name]: value })[name] }) as Partial<Filters>;
const searchOf = (value: string): string | null => parseListState({ q: value }).q;

/**
 * The text in the search box. While it is typed the box leads and the address follows; when the
 * address changes on its own (Back, or a link that clears it) the box follows the address.
 */
export function useSearchBox(q: string | null, ask: (q: string | null) => void) {
  const [text, setText] = useState(q ?? '');
  const asked = useRef(q);
  useEffect(() => {
    if (q !== asked.current) {
      asked.current = q;
      setText(q ?? '');
    }
  }, [q]);
  const search = (value: string) => {
    const next = searchOf(value);
    setText(value);
    if (next !== asked.current) {
      asked.current = next;
      ask(next);
    }
  };
  return { text, search };
}

type Change = (filters: Partial<Filters>, how: 'push' | 'replace') => void;

interface MoreProps {
  state: ListState;
  go: ListNavigation['go'];
  change: Change;
}

function Choices({ state, go, change }: MoreProps): JSX.Element {
  return (
    <S.Choices>
      <Select
        label={LIST_COPY.status}
        options={STATUS_OPTIONS}
        value={state.status ?? ALL}
        onChange={(value) => change(read('status', value ?? ALL), 'push')}
      />
      <Select
        label={LIST_COPY.type}
        options={TYPE_OPTIONS}
        value={state.type ?? ALL}
        onChange={(value) => change(read('type', value ?? ALL), 'push')}
      />
      <SegmentedTabs
        aria-label={LIST_COPY.look}
        variant="segmented"
        items={LOOK_OPTIONS}
        value={state.look}
        onChange={(look) =>
          go((asked) => ({ ...asked, look: look === 'list' ? 'list' : 'cards' }), 'replace')
        }
      />
    </S.Choices>
  );
}

/** The choices few people make, out of the way until asked for. */
function MoreFilters({ state, go, change }: MoreProps): JSX.Element {
  const [open, setOpen] = useState(false);
  const chosen = [state.status, state.type].filter((value) => value !== null).length;
  const close = () => setOpen(false);
  return (
    <>
      <Button variant="secondary" onClick={() => setOpen(true)}>
        {chosen === 0 ? LIST_COPY.filters : `${LIST_COPY.filters} (${chosen})`}
      </Button>
      <Dialog
        open={open}
        onClose={close}
        size="sm"
        title={LIST_COPY.filters}
        actions={<Button onClick={close}>{LIST_COPY.done}</Button>}
      >
        <Choices state={state} go={go} change={change} />
      </Dialog>
    </>
  );
}

interface CategoriesProps {
  names: readonly string[];
  chosen: string | null;
  change: Change;
}

/** The categories in use. A name is any text, so each is told apart from "All" by its place. */
function Categories({ names, chosen, change }: CategoriesProps): JSX.Element {
  const at = names.findIndex((name) => name.toLowerCase() === chosen?.toLowerCase());
  return (
    <S.Pills
      aria-label={LIST_COPY.category}
      options={[
        { value: ALL, label: LIST_COPY.allCategories },
        ...names.map((label, index) => ({ value: String(index), label })),
      ]}
      // None of these for the courses without a category, so "All" can be pressed from there.
      value={chosen === null ? ALL : String(at)}
      onChange={(value) => change({ category: names[Number(value)] ?? null }, 'push')}
    />
  );
}

export interface CourseToolbarProps {
  state: ListState;
  go: ListNavigation['go'];
  categories: readonly string[];
}

/** The categories, the search box and the rest. Each change is a new address, from its first page. */
export function CourseToolbar({ state, go, categories }: CourseToolbarProps): JSX.Element {
  const change: Change = (filters, how) =>
    go((asked: ListState) => withFilters(asked, filters), how);
  // Typing replaces the address, so Back does not step through every letter.
  const { text, search } = useSearchBox(state.q, (q) => change({ q }, 'replace'));
  return (
    <S.Toolbar role="search">
      {categories.length > 0 ? (
        <Categories names={categories} chosen={state.category} change={change} />
      ) : null}
      <S.Find>
        <SearchField
          aria-label={LIST_COPY.search}
          placeholder={LIST_COPY.searchHint}
          size="md"
          value={text}
          maxLength={MAX_SEARCH_LENGTH}
          debounceMs={350}
          onChange={search}
          onSearch={search}
        />
        <MoreFilters state={state} go={go} change={change} />
      </S.Find>
    </S.Toolbar>
  );
}
