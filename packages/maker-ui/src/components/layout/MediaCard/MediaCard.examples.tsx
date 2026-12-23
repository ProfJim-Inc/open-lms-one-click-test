import Card from '@mui/material/Card';
import CardActionArea from '@mui/material/CardActionArea';
import CardContent from '@mui/material/CardContent';
import Typography from '@mui/material/Typography';
import { useTheme } from '@mui/material/styles';
import type { JSX } from 'react';
import type { MakerExampleSet } from '../../../examples/types';
import { exampleArt } from '../shared/exampleArt';
import type { ExampleArtTone } from '../shared/exampleArt';
import { MediaCard } from './MediaCard';
import type { MediaCardProps } from './MediaCard.types';

const GRID = {
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fill, minmax(min(220px, 100%), 1fr))',
  gap: 24,
} as const;

const VARIANTS = ['outlined', 'inset', 'raised', 'elevated'] as const;

function ArtCard(props: Omit<MediaCardProps, 'image'> & { tone?: ExampleArtTone }): JSX.Element {
  const { tone, ...card } = props;
  return <MediaCard {...card} image={exampleArt(useTheme(), tone)} />;
}

function VariantCard({ variant }: { variant: (typeof VARIANTS)[number] }): JSX.Element {
  return (
    <Card variant={variant}>
      <CardActionArea>
        <CardContent component="span">
          <Typography variant="cardTitle" component="span">
            {variant}
          </Typography>
          <Typography variant="bodySm" component="span">
            Hover, focus or press it.
          </Typography>
        </CardContent>
      </CardActionArea>
    </Card>
  );
}

export const mediaCardExamples: MakerExampleSet = {
  group: 'Layout',
  component: 'MediaCard',
  examples: [
    {
      title: 'Course cards',
      render: () => (
        <div style={GRID}>
          <ArtCard
            href="#price"
            title="Handling price objections"
            label="Video"
            meta="Published"
            note="412 learners · 64% done"
            progress={0.64}
          />
          <ArtCard
            href="#renewal"
            tone="gold"
            title="Renewal"
            label="SCORM"
            meta="Draft"
            note="2 learners · 0% done"
            progress={null}
          />
          <ArtCard href="#project" tone="stone" title="Onboarding 2027" meta="6 courses" />
        </div>
      ),
    },
    {
      title: 'Long names',
      render: () => (
        <div style={GRID}>
          <ArtCard
            href="#long"
            title="Handling price objections with procurement teams in regulated industries"
            meta="12,418 learners in 36 divisions · 64% done"
            progress={0.64}
          />
          <ArtCard
            onClick={() => undefined}
            tone="gold"
            title="Datenschutzgrundverordnungsauffrischungskurs"
            meta="310 learners · 58% done"
            progress={0.58}
          />
        </div>
      ),
    },
    {
      title: 'Card variants',
      render: () => (
        <div style={GRID}>
          {VARIANTS.map((variant) => (
            <VariantCard key={variant} variant={variant} />
          ))}
        </div>
      ),
    },
  ],
};
