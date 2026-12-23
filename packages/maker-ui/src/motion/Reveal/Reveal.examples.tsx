import Typography from '@mui/material/Typography';
import type { JSX } from 'react';
import type { MakerExampleSet } from '../../examples/types';
import { SkeletonPresets } from '../Skeleton/SkeletonPresets';
import { ExampleCardFrame, ExampleGrid } from '../shared/ExampleFrames';
import { ExampleLoading } from '../shared/ExampleLoading';
import { Reveal } from './Reveal';
import { RevealGroup } from './RevealGroup';

const CARDS = ['Reading', 'Writing', 'Number sense', 'Geometry', 'Science', 'History'];

function Header(): JSX.Element {
  return (
    <ExampleLoading label="page header" fallback={<SkeletonPresets.PageHeader />}>
      <Reveal>
        <Typography variant="pageTitle" component="h4" sx={{ m: 0 }}>
          Overview
        </Typography>
        <Typography variant="body" component="p" color="text.secondary" sx={{ m: 0 }}>
          This week across all schools.
        </Typography>
      </Reveal>
    </ExampleLoading>
  );
}

function CardSkeletons(): JSX.Element {
  return (
    <ExampleGrid>
      {CARDS.map((name) => (
        <SkeletonPresets.Card key={name} />
      ))}
    </ExampleGrid>
  );
}

function Staggered(): JSX.Element {
  return (
    <ExampleLoading label="subject cards" fallback={<CardSkeletons />}>
      <ExampleGrid>
        <RevealGroup>
          {CARDS.map((name) => (
            <ExampleCardFrame key={name}>
              <h4>{name}</h4>
              <p>Practice minutes are up on last week. Most students finished a session.</p>
            </ExampleCardFrame>
          ))}
        </RevealGroup>
      </ExampleGrid>
    </ExampleLoading>
  );
}

export const revealExamples: MakerExampleSet = {
  group: 'Motion',
  component: 'Reveal',
  examples: [
    { title: 'Single reveal', render: () => <Header /> },
    { title: 'RevealGroup: staggered, capped at 4 steps', render: () => <Staggered /> },
  ],
};
