import type { MouseEvent } from 'react';
import type { MakerExampleSet } from '../../../examples/types';
import { CardIcon, ChatIcon, UsersIcon } from '../../../icons';
import { Lozenge } from '../Lozenge';
import { RowList } from './RowList';

// Examples stay on the page: links keep their href but never navigate.
const stay = (event: MouseEvent<HTMLElement>): void => event.preventDefault();

export const rowListExamples: MakerExampleSet = {
  group: 'Data',
  component: 'RowList',
  examples: [
    {
      title: 'Linked rows with tinted tiles',
      render: () => (
        <RowList
          aria-label="Needs your attention"
          items={[
            {
              key: 'r',
              title: '6 sessions need review',
              caption: 'The coach flagged a worrying remark',
              icon: <ChatIcon />,
              iconTone: 'warning',
              href: '#review',
              onClick: stay,
            },
            {
              key: 'p',
              title: '3 payments are past due',
              caption: 'Family subscriptions',
              icon: <CardIcon />,
              iconTone: 'error',
              href: '#billing',
              onClick: stay,
            },
            {
              key: 'l',
              title: '22 learners haven’t signed in',
              caption: 'Invited and not yet started',
              icon: <UsersIcon />,
              iconTone: 'info',
              href: '#learners',
              onClick: stay,
            },
          ]}
        />
      ),
    },
    {
      title: 'Meters with values and a badge',
      render: () => (
        <RowList
          aria-label="Least active schools"
          items={[
            {
              key: 'a',
              title: 'Riverside Primary',
              meter: 0.21,
              badge: <Lozenge tone="warning">Low</Lozenge>,
              value: '21%',
            },
            {
              key: 'b',
              title: 'Aspen Grove Middle',
              caption: 'North district · 41 learners',
              meter: 0.38,
              badge: <Lozenge tone="warning">Low</Lozenge>,
              value: '38%',
            },
            { key: 'c', title: 'Birch Hill School', meter: 0.62, value: '62%' },
          ]}
        />
      ),
    },
    {
      title: 'Activity with times',
      render: () => (
        <RowList
          aria-label="Recent activity"
          items={[
            { key: 'a', title: 'Priya R. finished Pricing certification', value: '12 min ago' },
            { key: 'b', title: 'Dev M. started Renewal call practice', value: '40 min ago' },
          ]}
        />
      ),
    },
  ],
};
