'use client';

import { ChevronLeftIcon, ChevronRightIcon } from '@open-lms/maker-ui';
import type { JSX } from 'react';
import { TouchButton } from '../_ui/TouchButton';
import type { Step } from './paging';
import * as S from './styles';
import type { PreviousPage } from './trail';

export interface PagerProps {
  /** Names the pager for screen readers, as "Pages of people". */
  label: string;
  /** How many rows this page shows, in words. The API gives no total, so none is claimed. */
  countText: string;
  onFirstPage: boolean;
  previous: PreviousPage;
  next: string | null;
  /** A change of any kind is on its way; the page ignores paging until it is shown. */
  pending: boolean;
  /** The page change on its way, if the change on its way is one. */
  paging: Step | null;
  onPage: (step: Step, after: string | null) => void;
  /** On a phone the buttons are as tall as a finger needs. */
  touch?: boolean;
}

/**
 * Previous and Next. The API can only say where the next page starts, so the way back is what
 * this tab remembers; a page opened from a link offers "First page" instead.
 */
export function Pager(props: PagerProps): JSX.Element {
  const { label, countText, onFirstPage, previous, next, pending, paging, onPage } = props;
  const busy = (taken: Step): boolean => pending && paging === taken;
  const waiting = pending || undefined;
  const size = props.touch ? 'lg' : 'md';
  return (
    <S.PagerRoot aria-label={label}>
      <S.PagerCount>{countText}</S.PagerCount>
      {onFirstPage && next === null ? null : (
        <S.PagerButtons>
          <TouchButton
            variant="secondary"
            size={size}
            startIcon={<ChevronLeftIcon />}
            disabled={onFirstPage}
            loading={busy('back')}
            aria-disabled={waiting}
            onClick={() => onPage('back', previous.known ? previous.after : null)}
          >
            {onFirstPage || previous.known ? 'Previous' : 'First page'}
          </TouchButton>
          <TouchButton
            variant="secondary"
            size={size}
            endIcon={<ChevronRightIcon />}
            disabled={next === null}
            loading={busy('next')}
            aria-disabled={waiting}
            onClick={() => onPage('next', next)}
          >
            Next
          </TouchButton>
        </S.PagerButtons>
      )}
    </S.PagerRoot>
  );
}
