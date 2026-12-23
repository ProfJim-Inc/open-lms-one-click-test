import { useRef } from 'react';
import type { JSX } from 'react';
import { Button } from '../../actions/Button';
import { IconButton } from '../../actions/IconButton';
import { mergeRefs, useFocusRescue } from '../../internal';
import { clampPage } from '../Pagination/pageModel';
import { CompactPosition, CompactRoot, CompactSteps, SpokenPosition } from './CompactPager.styles';
import type { CompactPagerLabels, CompactPagerProps } from './CompactPager.types';
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  ChevronsLeftIcon,
  ChevronsRightIcon,
} from '../../../icons';
import type { MakerIconComponent } from '../../../icons';

export const defaultCompactPagerLabels: CompactPagerLabels = {
  nav: 'Pages',
  first: 'First page',
  previous: 'Previous page',
  next: 'Next page',
  last: 'Last page',
  position: (page, pages) => `${page} / ${pages}`,
  positionLabel: (page, pages) => `Page ${page} of ${pages}`,
};

type StepKey = 'first' | 'previous' | 'next' | 'last';

interface StepSpec {
  key: StepKey;
  Icon: MakerIconComponent;
  target: (page: number, pages: number) => number;
  atEdge: (page: number, pages: number) => boolean;
}

const atStart = (page: number): boolean => page <= 1;
const atEnd = (page: number, pages: number): boolean => page >= pages;

const BEFORE: readonly StepSpec[] = [
  { key: 'first', Icon: ChevronsLeftIcon, target: () => 1, atEdge: atStart },
  { key: 'previous', Icon: ChevronLeftIcon, target: (page) => page - 1, atEdge: atStart },
];
const AFTER: readonly StepSpec[] = [
  { key: 'next', Icon: ChevronRightIcon, target: (page) => page + 1, atEdge: atEnd },
  { key: 'last', Icon: ChevronsRightIcon, target: (_page, pages) => pages, atEdge: atEnd },
];

interface StepsProps {
  specs: readonly StepSpec[];
  page: number;
  pages: number;
  labels: CompactPagerLabels;
  onPageChange: (page: number) => void;
}

function Steps({ specs, page, pages, labels, onPageChange }: StepsProps): JSX.Element {
  const buttons = specs.map((spec) => (
    <IconButton
      key={spec.key}
      aria-label={labels[spec.key]}
      disabled={spec.atEdge(page, pages)}
      onClick={() => onPageChange(spec.target(page, pages))}
    >
      <spec.Icon />
    </IconButton>
  ));
  return <>{buttons}</>;
}

function Position({ page, pages, labels }: Omit<StepsProps, 'specs' | 'onPageChange'>) {
  return (
    <CompactPosition aria-live="polite" aria-atomic="true">
      <span aria-hidden="true">{labels.position(page, pages)}</span>
      <SpokenPosition>{labels.positionLabel(page, pages)}</SpokenPosition>
    </CompactPosition>
  );
}

/** First or last as a text button ("Newest", "Oldest"), for `ends="text"`. */
function TextEnd({
  spec,
  page,
  pages,
  labels,
  onPageChange,
}: Omit<StepsProps, 'specs'> & { spec: StepSpec }) {
  return (
    <Button
      variant="tertiary"
      size="sm"
      disabled={spec.atEdge(page, pages)}
      onClick={() => onPageChange(spec.target(page, pages))}
    >
      {labels[spec.key]}
    </Button>
  );
}

function IconSteps(steps: Omit<StepsProps, 'specs'>): JSX.Element {
  return (
    <CompactSteps>
      <Steps specs={BEFORE} {...steps} />
      <Position {...steps} />
      <Steps specs={AFTER} {...steps} />
    </CompactSteps>
  );
}

function TextSteps(steps: Omit<StepsProps, 'specs'>): JSX.Element {
  const [first, previous] = BEFORE as [StepSpec, StepSpec];
  const [next, last] = AFTER as [StepSpec, StepSpec];
  return (
    <>
      <TextEnd spec={first} {...steps} />
      <CompactSteps>
        <Steps specs={[previous]} {...steps} />
        <Position {...steps} />
        <Steps specs={[next]} {...steps} />
      </CompactSteps>
      <TextEnd spec={last} {...steps} />
    </>
  );
}

/** Secondary pager (v14 version history): « ‹ 3 / 12 › », or Newest … ‹ 3 / 12 › … Oldest. */
export function CompactPager(props: CompactPagerProps): JSX.Element {
  const {
    page: raw,
    pages: count,
    onPageChange,
    jumpSlot,
    labels: custom,
    ref,
    ends = 'icons',
    ...nav
  } = props;
  const labels = { ...defaultCompactPagerLabels, ...custom };
  const pages = Math.max(1, Math.floor(count) || 1);
  const page = clampPage(raw, pages);
  const root = useRef<HTMLElement>(null);
  const { onFocus } = useFocusRescue(root);
  const steps = { page, pages, labels, onPageChange };
  return (
    <CompactRoot
      {...nav}
      ref={mergeRefs(root, ref)}
      aria-label={labels.nav}
      onFocus={onFocus}
      data-ends={ends}
    >
      {ends === 'text' ? <TextSteps {...steps} /> : <IconSteps {...steps} />}
      {jumpSlot?.({ page, pages, onPageChange })}
    </CompactRoot>
  );
}
