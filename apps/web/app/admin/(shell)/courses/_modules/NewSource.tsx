'use client';

import { SegmentedTabs } from '@open-lms/maker-ui';
import { useId, useState, type JSX, type ReactNode } from 'react';
import type { LibraryPick } from '../_library/pick/find-items';
import { nextKey, type Draft, type DraftItem } from './draft';
import { EDITOR_COPY as C } from './editor-copy';
import { PackageArea } from './package-part-styles';
import type { ItemForm } from './useItemForm';

/** Where a new item comes from: the library, or what is typed or uploaded here. */
export type Source = 'library' | 'new';

const itemFrom = ({ id, title, description, content }: LibraryPick, key: string): DraftItem => ({
  key,
  id: null,
  title,
  description,
  content,
  started: false,
  libraryItemId: id,
});

interface PickingOptions {
  draft: Draft;
  form: ItemForm;
  onSave: (item: DraftItem) => void;
}

/** Which tab is open, and adding from the library. The dialog stays open for the next item. */
export function usePicking({ draft, form, onSave }: PickingOptions) {
  const [source, setSource] = useState<Source>('library');
  const show = (next: Source) => {
    // "Added" on a button is about the tab it was pressed in.
    form.settle();
    setSource(next);
  };
  const [last, setLast] = useState<string | null>(null);
  const pick = (picked: LibraryPick) => {
    onSave(itemFrom(picked, nextKey(draft)));
    form.wentIn(picked.title);
    setLast(picked.id);
  };
  return { source, show, pick, added: form.isFresh ? last : null };
}

export type Picking = ReturnType<typeof usePicking>;

interface SourceTabsProps {
  picking: Picking;
  children: ReactNode;
}

/** "From library" and "New link or file", with what belongs to the one that is open. */
export function SourceTabs({ picking, children }: SourceTabsProps): JSX.Element {
  const id = useId();
  const { source, show } = picking;
  const tab = (value: Source, label: string) => ({
    value,
    label,
    id: `${id}-${value}`,
    controls: `${id}-panel`,
  });
  return (
    <>
      <SegmentedTabs
        aria-label={C.from}
        variant="segmented"
        items={[tab('library', C.fromLibrary), tab('new', C.fromNew)]}
        value={source}
        onChange={(value) => show(value === 'new' ? 'new' : 'library')}
      />
      <PackageArea role="tabpanel" id={`${id}-panel`} aria-labelledby={`${id}-${source}`}>
        {children}
      </PackageArea>
    </>
  );
}
