'use client';

import { MediaCard } from '@open-lms/maker-ui';
import type { JSX } from 'react';
import { useCoursePicture } from '../_cover/useCoursePicture';
import { Grid } from '../_list/styles';
import { LIBRARY_COPY, libraryKindLabel } from './copy';
import type { LibraryCard } from './load';

function Tile({ item }: { item: LibraryCard }): JSX.Element {
  return (
    <MediaCard
      image={useCoursePicture(item)}
      title={item.title}
      meta={libraryKindLabel(item.kind)}
    />
  );
}

export interface LibraryGridProps {
  items: readonly LibraryCard[];
  busy: boolean;
}

/** The items as cards with a picture, three across on a wide screen. */
export function LibraryGrid({ items, busy }: LibraryGridProps): JSX.Element {
  return (
    <Grid aria-label={LIBRARY_COPY.list} aria-busy={busy || undefined}>
      {items.map((item) => (
        <li key={item.id}>
          <Tile item={item} />
        </li>
      ))}
    </Grid>
  );
}
