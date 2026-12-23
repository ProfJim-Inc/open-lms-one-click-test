'use client';

import {
  useListNavigation as useNavigation,
  usePreviousPage as usePrevious,
  type ListChange as Change,
  type ListNavigation as Navigation,
  type Navigate as NavigateTo,
} from '../../../_list/navigation';
import type { PreviousPage } from '../../../_list/trail';
import { filterKey, listHref, type ListState } from './list-state';
import { TRAIL_KEY } from './trail';

export type { NavigateHow } from '../../../_list/navigation';
export type ListChange = Change<ListState>;
export type Navigate = NavigateTo<ListState>;
export type ListNavigation = Navigation<ListState>;

/** The people list's moves: each one a new address. */
export const useListNavigation = (shown: ListState): ListNavigation =>
  useNavigation(shown, listHref);

/** The page before this one of the people list, when this tab has been there. */
export const usePreviousPage = (state: ListState, next: string | null): PreviousPage =>
  usePrevious({ key: TRAIL_KEY, filters: filterKey(state), after: state.after, next });
