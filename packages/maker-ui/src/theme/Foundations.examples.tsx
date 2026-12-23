import type { MakerExampleSet } from '../examples/types';
import { SpacingScale, Swatches, TokenTiles, TypeScale } from './foundations/FoundationParts';
import { makerTokens } from './tokens';

const t = makerTokens;

const corners = Object.entries(t.corner);
const shadows = Object.entries(t.shadows);

export const foundationsExamples: MakerExampleSet = {
  group: 'Foundations',
  component: 'Tokens',
  examples: [
    { title: 'Colour: surface', render: () => <Swatches group={t.surface} /> },
    { title: 'Colour: text', render: () => <Swatches group={t.text} /> },
    { title: 'Colour: border', render: () => <Swatches group={t.border} /> },
    { title: 'Colour: status', render: () => <Swatches group={t.status} /> },
    {
      title: 'Colour: scales',
      render: () => (
        <Swatches
          group={{ teal: t.teal, gold: t.gold, ink: t.ink, stone: t.stone, paper: t.paper }}
        />
      ),
    },
    { title: 'Type scale', render: () => <TypeScale /> },
    { title: 'Spacing', render: () => <SpacingScale /> },
    {
      title: 'Radii',
      render: () => <TokenTiles entries={corners} style={(r) => ({ borderRadius: r })} />,
    },
    {
      title: 'Shadows',
      render: () => <TokenTiles entries={shadows} style={(s) => ({ boxShadow: String(s) })} />,
    },
  ],
};
