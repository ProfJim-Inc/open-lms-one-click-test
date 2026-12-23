import { useRef } from 'react';
import type { HTMLAttributes, JSX, ReactNode } from 'react';
import { IconButton } from '../../actions/IconButton';
import { mergeRefs, useFocusRescue } from '../../internal';
import { PageSizeSelect } from './PageSizeSelect';
import { pageKeepingRow, pageWindow } from './pageModel';
import type { PageWindow } from './pageModel';
import { defaultPaginationLabels } from './paginationLabels';
import type { PaginationLabels } from './paginationLabels';
import { PagerGroup, PagerSteps, PagerText, PaginationRoot } from './Pagination.styles';
import type { PageSizeSlotProps, PaginationProps } from './Pagination.types';
import { ChevronLeftIcon, ChevronRightIcon } from '../../../icons';

const DEFAULT_SIZES: readonly number[] = [10, 25, 50];
const STEP = '[data-pager-step]:not(:disabled)';

type SizeProps = Pick<
  PaginationProps,
  'pageSize' | 'onPageChange' | 'onPageSizeChange' | 'pageSizeOptions' | 'pageSizeSlot'
>;

function sizeControl(props: SizeProps, view: PageWindow, label: string): ReactNode {
  const { onPageSizeChange, onPageChange, pageSizeSlot, pageSize } = props;
  if (!onPageSizeChange) {
    return null;
  }
  const slot: PageSizeSlotProps = {
    value: pageSize,
    options: props.pageSizeOptions ?? DEFAULT_SIZES,
    label,
    onChange: (size) => {
      onPageSizeChange(size);
      onPageChange(pageKeepingRow(view.from, size));
    },
  };
  return pageSizeSlot ? pageSizeSlot(slot) : <PageSizeSelect {...slot} />;
}

interface StepsProps {
  view: PageWindow;
  labels: PaginationLabels;
  onPageChange: (page: number) => void;
}

function Steps({ view, labels, onPageChange }: StepsProps): JSX.Element {
  return (
    <PagerSteps>
      <IconButton
        aria-label={labels.previous}
        data-pager-step="previous"
        disabled={!view.hasPrevious}
        onClick={() => onPageChange(view.page - 1)}
      >
        <ChevronLeftIcon />
      </IconButton>
      <IconButton
        aria-label={labels.next}
        data-pager-step="next"
        disabled={!view.hasNext}
        onClick={() => onPageChange(view.page + 1)}
      >
        <ChevronRightIcon />
      </IconButton>
    </PagerSteps>
  );
}

type OwnProps = Omit<PaginationProps, keyof Omit<HTMLAttributes<HTMLElement>, 'onChange'>>;

function splitProps(props: PaginationProps): { own: OwnProps; nav: HTMLAttributes<HTMLElement> } {
  const { page, pageSize, total, onPageChange, onPageSizeChange, ...more } = props;
  const { pageSizeOptions, pageSizeSlot, hasNextPage, labels, ref, ...nav } = more;
  const own = { page, pageSize, total, onPageChange, onPageSizeChange, pageSizeOptions };
  return { own: { ...own, pageSizeSlot, hasNextPage, labels, ref }, nav };
}

/** Table pager (v14 `.tfoot`): range text, rows per page, page position, previous and next. */
export function Pagination(props: PaginationProps): JSX.Element {
  const { own, nav } = splitProps(props);
  const labels = { ...defaultPaginationLabels, ...own.labels };
  const view = pageWindow(own, own.hasNextPage ?? true);
  const root = useRef<HTMLElement>(null);
  const { onFocus } = useFocusRescue(root, STEP);
  return (
    <PaginationRoot
      {...nav}
      ref={mergeRefs(root, own.ref)}
      aria-label={labels.nav}
      onFocus={onFocus}
    >
      <PagerText data-pager-range>{labels.range(view)}</PagerText>
      <PagerGroup>
        {sizeControl(own, view, labels.rowsPerPage)}
        <PagerText aria-live="polite" aria-atomic="true">
          {labels.page(view)}
        </PagerText>
        <Steps view={view} labels={labels} onPageChange={own.onPageChange} />
      </PagerGroup>
    </PaginationRoot>
  );
}
