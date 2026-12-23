'use client';

import { MAX_SEARCH_LENGTH } from '@open-lms/contracts';
import { Button, Notice, SearchField } from '@open-lms/maker-ui';
import { useEffect, useRef, type JSX, type Ref } from 'react';
import { VisuallyHidden } from '../../../../_ui/parts';
import { useCoursePicture } from '../../_cover/useCoursePicture';
import { itemsText, libraryKindLabel } from '../copy';
import type { LibraryPick } from './find-items';
import { findFailed, PICK_COPY as C } from './pick-copy';
import * as S from './styles';
import { useLibraryItems, type LibraryItems } from './useLibraryItems';

export interface FromLibraryProps {
  /** The author pressed Add on this item. What happens next is up to the popup. */
  onAdd: (item: LibraryPick) => void;
  /** The id of the item that just went in: its button says so for a moment. */
  added?: string | null;
  /** No more fits where it would go. */
  isFull?: boolean;
}

function Row(props: FromLibraryProps & { item: LibraryPick }): JSX.Element {
  const { item, onAdd, added, isFull = false } = props;
  const isAdded = added === item.id;
  const label = isAdded ? C.added : C.add;
  return (
    <S.Item>
      <img src={useCoursePicture(item)} alt="" />
      <S.Words>
        <S.Name>{item.title}</S.Name>
        <S.Quiet>{libraryKindLabel(item.content.kind)}</S.Quiet>
      </S.Words>
      <Button
        size="sm"
        variant="secondary"
        aria-label={`${label} ${item.title}`}
        disabled={isFull}
        // A second press while it says "Added" is a double click, not another item.
        onClick={() => (isAdded ? undefined : onAdd(item))}
      >
        {label}
      </Button>
    </S.Item>
  );
}

interface FoundProps extends FromLibraryProps {
  found: LibraryItems;
  at: Ref<HTMLUListElement>;
}

function Found({ found, at, ...row }: FoundProps): JSX.Element | null {
  const { items, loading, failure, search } = found;
  if (items.length > 0) {
    return (
      <S.Items ref={at} tabIndex={-1} aria-label={C.list} aria-busy={loading || undefined}>
        {items.map((item) => (
          <Row key={item.id} item={item} {...row} />
        ))}
      </S.Items>
    );
  }
  if (loading) {
    // The status line below says it to a screen reader.
    return <S.Nothing aria-hidden>{C.loading}</S.Nothing>;
  }
  return failure ? null : <S.Nothing>{search === '' ? C.empty : C.none}</S.Nothing>;
}

function Failed({ found }: { found: LibraryItems }): JSX.Element | null {
  const again = (
    <Button size="sm" variant="secondary" onClick={found.retry}>
      {C.retry}
    </Button>
  );
  return found.failure ? (
    <Notice tone="warning" role="alert" action={again}>
      {findFailed(found.failure)}
    </Notice>
  ) : null;
}

/** "Show more" goes away with the last page, so focus moves to the list it was under. */
function useFocusOnLastPage(next: string | null) {
  const list = useRef<HTMLUListElement>(null);
  const before = useRef(next);
  useEffect(() => {
    if (before.current !== null && next === null && document.activeElement === document.body) {
      list.current?.focus();
    }
    before.current = next;
  }, [next]);
  return list;
}

const shownText = ({ loading, items }: LibraryItems): string =>
  loading ? C.loading : `${itemsText(items.length)} shown.`;

/**
 * The "From library" tab of the "Add item" popup: a search, the items that fit it and a way to
 * add one. It loads what it shows, so the popup only has to draw it and take the item.
 */
export function FromLibrary(props: FromLibraryProps): JSX.Element {
  const found = useLibraryItems();
  const list = useFocusOnLastPage(found.next);
  return (
    <S.Stack>
      <SearchField
        aria-label={C.search}
        placeholder={C.search}
        size="md"
        maxLength={MAX_SEARCH_LENGTH}
        debounceMs={350}
        onChange={found.find}
      />
      <Found {...props} found={found} at={list} />
      <Failed found={found} />
      {found.next !== null && found.failure === null ? (
        <Button variant="secondary" loading={found.loading} onClick={found.more}>
          {C.more}
        </Button>
      ) : null}
      <VisuallyHidden role="status">{shownText(found)}</VisuallyHidden>
    </S.Stack>
  );
}
