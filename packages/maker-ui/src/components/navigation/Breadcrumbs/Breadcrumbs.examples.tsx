import type { MakerExampleSet } from '../../../examples/types';
import { Breadcrumbs } from './Breadcrumbs';
import type { BreadcrumbItem } from './Breadcrumbs.types';

const noop = (): void => undefined;
const ROOT = 'All prompts';

const SHORT: readonly BreadcrumbItem[] = [
  { label: ROOT, onClick: noop },
  { label: 'Onboarding', onClick: noop },
  { label: 'Welcome message' },
];

const LONG: readonly BreadcrumbItem[] = [
  { label: ROOT, href: '#all' },
  { label: 'Districts', href: '#districts' },
  { label: 'North Valley', href: '#north-valley' },
  { label: 'Middle schools', href: '#middle' },
  { label: 'Grade 7', href: '#grade-7' },
  { label: 'Reading check-in' },
];

const LONG_NAMES: readonly BreadcrumbItem[] = [
  { label: ROOT, onClick: noop },
  {
    label: 'Science and engineering practices for the spring semester cohort',
    onClick: noop,
  },
  { label: 'A very long current page name that keeps going well past the crumb limit' },
];

export const breadcrumbsExamples: MakerExampleSet = {
  group: 'Navigation',
  component: 'Breadcrumbs',
  examples: [
    { title: 'Buttons', render: () => <Breadcrumbs items={SHORT} /> },
    { title: 'Links, collapsed middle', render: () => <Breadcrumbs items={LONG} /> },
    { title: 'Long names truncate', render: () => <Breadcrumbs items={LONG_NAMES} /> },
    {
      title: 'Single item',
      render: () => <Breadcrumbs items={[{ label: ROOT }]} labels={{ nav: 'Folder path' }} />,
    },
  ],
};
