import { styled } from '@mui/material/styles';
import type { MakerExampleSet } from '../examples/types';
import { iconComponentName } from './createIcon';
import { ICON_NAMES, MakerIcon } from './MakerIcon';

const Grid = styled('ul')(({ theme }) => ({
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fill, minmax(136px, 1fr))',
  gap: theme.maker.space.sm,
  margin: 0,
  padding: 0,
  listStyle: 'none',
}));

const Tile = styled('li')(({ theme }) => ({
  display: 'grid',
  justifyItems: 'center',
  gap: theme.maker.space.xs,
  padding: theme.maker.space.sm,
  borderRadius: theme.maker.corner.default,
  border: `${theme.maker.borderWidth.default}px solid ${theme.maker.border.default}`,
  minWidth: 0,
  color: theme.maker.text.primary,
  textAlign: 'center',
  overflowWrap: 'anywhere',
  ...theme.typography.caption,
}));

export const iconsExamples: MakerExampleSet = {
  group: 'Foundations',
  component: 'Icons',
  examples: [
    {
      title: 'All icons (import by component name)',
      render: () => (
        <Grid>
          {ICON_NAMES.map((name) => (
            <Tile key={name}>
              <MakerIcon name={name} size={20} />
              <span>{iconComponentName(name)}</span>
            </Tile>
          ))}
        </Grid>
      ),
    },
  ],
};
