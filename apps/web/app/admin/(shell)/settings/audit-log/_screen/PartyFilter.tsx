'use client';

import {
  RemoteSearchSelect,
  type RemotePage,
  type RemotePageRequest,
  type SelectOption,
} from '@open-lms/maker-ui';
import type { JSX } from 'react';
import { usePeopleSearch } from '../../../people/_pick/people-search';
import * as C from '../_copy/screen';
import { DIRECTORY } from '../_state/address';

const ANYONE = 'anyone';
const DIRECTORY_OPTION: SelectOption = { value: DIRECTORY, label: C.DIRECTORY_SYNC };

export interface PartyFilterProps {
  label: string;
  /** What the filter says while it is not set. */
  anyone: string;
  /** Goes before the name once it is. */
  prefix: string;
  /** A person's id, `directory`, or null for anyone. */
  value: string | null;
  /** The name of the person in `value`, when it is known. */
  name: string | null;
  /** Offers every change the directory sync made as one choice. */
  withDirectory?: boolean;
  onChange: (value: string | null) => void;
}

const nameOf = (value: string, name: string | null): string =>
  value === DIRECTORY ? C.DIRECTORY_SYNC : (name ?? C.SOMEONE);

/** Anyone, the directory sync, or one person found by name or email. */
export function PartyFilter(props: PartyFilterProps): JSX.Element {
  const { label, anyone, prefix, value, name, withDirectory = false, onChange } = props;
  const search = usePeopleSearch();
  const all: SelectOption = { value: ANYONE, label: anyone };
  const fixed = withDirectory ? [all, DIRECTORY_OPTION] : [all];
  const loadPage = async (request: RemotePageRequest): Promise<RemotePage> =>
    request.query.trim() === '' ? { options: fixed, hasMore: false } : search.loadPage(request);
  return (
    <RemoteSearchSelect
      label={label}
      searchLabel={C.FIND_PERSON}
      value={value ?? ANYONE}
      size="xs"
      prefix={value === null ? undefined : prefix}
      valueLabel={value === null ? anyone : nameOf(value, name)}
      active={value !== null}
      loadPage={loadPage}
      errorText={() => C.FIND_FAILED}
      onChange={(picked) => onChange(picked === ANYONE ? null : picked)}
    />
  );
}
