import { useId, useState } from 'react';
import type { ComponentProps, JSX } from 'react';
import type { MakerExampleSet } from '../../../examples/types';
import { SegmentedTabs } from './SegmentedTabs';
import type { SegmentedTab } from './SegmentedTabs.types';

const PEOPLE: readonly SegmentedTab[] = [
  { value: 'learners', label: 'Learners', count: 864 },
  { value: 'teachers', label: 'Teachers', count: 42 },
  { value: 'admins', label: 'Admins', count: 3 },
];

const STATUS: readonly SegmentedTab[] = [
  { value: 'live', label: 'Live', count: 12 },
  { value: 'archived', label: 'Archived', count: 4 },
];

const MANY: readonly SegmentedTab[] = [
  'All',
  'Grade 6',
  'Grade 7',
  'Grade 8',
  'Grade 9',
  'Grade 10',
  'Grade 11',
  'Grade 12',
].map((label, index) => ({ value: label, label, count: 120 + index * 7 }));

const SETTINGS: readonly SegmentedTab[] = [
  { value: 'connectors', label: 'Connectors', href: '#connectors' },
  { value: 'audit', label: 'Audit log', href: '#audit-log' },
  { value: 'branding', label: 'Branding', href: '#branding' },
];

// Examples stay on the page: the tabs keep their href but never navigate.
function StayLink({ onClick, ...link }: ComponentProps<'a'>): JSX.Element {
  return (
    <a
      {...link}
      onClick={(event) => {
        onClick?.(event);
        event.preventDefault();
      }}
    />
  );
}

function WithPanels(): JSX.Element {
  const base = useId();
  const [tab, setTab] = useState('learners');
  const items = PEOPLE.map((item) => ({
    ...item,
    id: `${base}-${item.value}-tab`,
    controls: `${base}-${item.value}-panel`,
  }));
  return (
    <div style={{ display: 'grid', gap: 12 }}>
      <SegmentedTabs aria-label="People" items={items} value={tab} onChange={setTab} />
      <div role="tabpanel" id={`${base}-${tab}-panel`} aria-labelledby={`${base}-${tab}-tab`}>
        Showing {tab}
      </div>
    </div>
  );
}

export const segmentedTabsExamples: MakerExampleSet = {
  group: 'Navigation',
  component: 'SegmentedTabs',
  examples: [
    { title: 'With counts and panels', render: () => <WithPanels /> },
    {
      title: 'Segmented (equal-width modes)',
      render: () => (
        <div style={{ maxWidth: 420 }}>
          <SegmentedTabs
            aria-label="Organisation source"
            variant="segmented"
            items={[
              { value: 'new', label: 'New organisation' },
              { value: 'studio', label: 'From the course library' },
            ]}
          />
        </div>
      ),
    },
    {
      title: 'Status filter',
      render: () => <SegmentedTabs aria-label="Status" items={STATUS} defaultValue="live" />,
    },
    {
      title: 'Disabled tab',
      render: () => (
        <SegmentedTabs
          aria-label="Reports"
          items={[
            { value: 'usage', label: 'Usage' },
            { value: 'outcomes', label: 'Outcomes', disabled: true },
            { value: 'exports', label: 'Exports' },
          ]}
        />
      ),
    },
    {
      title: 'Manual activation',
      render: () => (
        <SegmentedTabs aria-label="Grades" items={MANY.slice(0, 4)} activation="manual" />
      ),
    },
    {
      title: 'Link tabs',
      render: () => (
        <SegmentedTabs
          aria-label="Settings"
          items={SETTINGS}
          defaultValue="audit"
          linkComponent={StayLink}
        />
      ),
    },
    {
      title: 'Scrolls when narrow',
      render: () => (
        <div style={{ maxWidth: 280 }}>
          <SegmentedTabs aria-label="Grade" items={MANY} />
        </div>
      ),
    },
    {
      title: 'Narrow with a later tab selected',
      render: () => (
        <div style={{ maxWidth: 280 }}>
          <SegmentedTabs aria-label="Grade" items={MANY} defaultValue="Grade 10" />
        </div>
      ),
    },
  ],
};
