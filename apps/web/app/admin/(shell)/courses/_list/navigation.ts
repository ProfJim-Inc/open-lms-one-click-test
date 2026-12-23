'use client';

import {
  useListNavigation as useNavigation,
  type ListNavigation as Navigation,
} from '../../../_list/navigation';
import { listHref, type ListState } from './list-state';

export type ListNavigation = Navigation<ListState>;

/** The moves of the list of courses at `base`: each one a new address. */
export const useListNavigation = (shown: ListState, base: string): ListNavigation =>
  useNavigation(shown, (state) => listHref(state, base));
