'use client';

import { Button, Notice, PageHeader, PlusIcon } from '@open-lms/maker-ui';
import { useRouter } from 'next/navigation';
import { useState, type JSX } from 'react';
import { PageStack } from '../../../_ui/parts';
import { SectionNav } from '../_sections/SectionNav';
import { AddItemDialog } from './AddItemDialog';
import { addedText, LIBRARY_COPY as C } from './copy';
import { LIBRARY_PATH, libraryHref } from './library-state';
import { LibraryList } from './LibraryList';
import type { LibraryView } from './load';

export interface LibraryScreenProps {
  view: LibraryView;
  refusedSearch?: boolean;
}

/** The Library half of the Courses section: its heading and the way to add to it, then the items. */
export function LibraryScreen({ view, refusedSearch = false }: LibraryScreenProps): JSX.Element {
  const router = useRouter();
  const [adding, setAdding] = useState(false);
  const [added, setAdded] = useState<string | null>(null);
  const open = () => {
    setAdded(null);
    setAdding(true);
  };
  const onAdded = (title: string) => {
    setAdding(false);
    setAdded(title);
    // The newest comes first, but a search or a later page could still hide it.
    if (libraryHref(view.state) !== LIBRARY_PATH) {
      router.push(LIBRARY_PATH);
    }
  };
  return (
    <PageStack>
      <PageHeader
        breadcrumbs={<SectionNav current="library" />}
        title={C.title}
        description={C.intro}
        actions={
          <Button startIcon={<PlusIcon />} onClick={open}>
            {C.add}
          </Button>
        }
      />
      {added === null ? null : (
        <Notice tone="info" role="status">
          {addedText(added)}
        </Notice>
      )}
      <LibraryList view={view} refusedSearch={refusedSearch} />
      {adding ? <AddItemDialog onAdded={onAdded} onClose={() => setAdding(false)} /> : null}
    </PageStack>
  );
}
