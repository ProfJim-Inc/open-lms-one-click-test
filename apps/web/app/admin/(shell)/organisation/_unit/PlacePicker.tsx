'use client';

import type { OrgUnit } from '@open-lms/contracts';
import { RadioGroup, SearchField, Spinner } from '@open-lms/maker-ui';
import { useState, type JSX, type KeyboardEvent } from 'react';
import { NOTHING_FOUND, ROW_COPY } from '../_copy/org-tree';
import { usePages } from '../_data/usePages';
import { ListEnd } from '../_parts/ListEnd';
import { Quiet, Stack } from '../_tree/styles';
import { moveOptions, TO_TOP, type Place } from './move-options';

const LABEL = 'Search for the new place';

// Enter in the search box would send the form around it.
const keepForm = (event: KeyboardEvent): void => {
  if (event.key === 'Enter') {
    event.preventDefault();
  }
};

const valueOf = (place: Place): string => (typeof place === 'string' ? place : (place?.id ?? ''));

interface PlacePickerProps {
  unit: OrgUnit;
  place: Place;
  onPlace: (place: Place) => void;
}

/** Chooses where a unit goes: the top, or a unit found by name. It starts with the top units. */
export function PlacePicker({ unit, place, onPlace }: PlacePickerProps): JSX.Element {
  const [text, setText] = useState('');
  const search = text.trim();
  const found = usePages<OrgUnit>({ view: 'units', ...(search === '' ? {} : { q: search }) });
  const options = moveOptions(unit, found.items, place);
  const nothing = found.status === 'loaded' && found.items.length === 0;
  const choose = (value: string): void => {
    const target = found.items.find(({ id }) => id === value);
    onPlace(value === TO_TOP ? TO_TOP : (target ?? place));
  };
  return (
    <Stack>
      <SearchField
        size="md"
        aria-label={LABEL}
        placeholder={LABEL}
        value={text}
        maxLength={100}
        debounceMs={300}
        onChange={setText}
        onKeyDown={keepForm}
      />
      <RadioGroup
        aria-label="New place"
        options={options}
        value={valueOf(place)}
        onChange={choose}
      />
      {found.status === 'loading' ? <Spinner /> : null}
      <Quiet role="status">{nothing ? NOTHING_FOUND : ''}</Quiet>
      <ListEnd pages={found} moreLabel={ROW_COPY.more} />
    </Stack>
  );
}
