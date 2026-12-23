import { styled } from '@mui/material/styles';
import { toneRules } from '../shared/toneRules';

// v14 `.loz`: 24px, 6px corner, micro caps.
export const LozengeRoot = styled('span')(({ theme }) => ({
  ...theme.typography.micro,
  display: 'inline-flex',
  alignItems: 'center',
  gap: 5,
  height: 24,
  maxWidth: '100%',
  padding: `0 ${theme.maker.space.xs}px`,
  borderRadius: theme.maker.corner.controlXs,
  lineHeight: 1,
  whiteSpace: 'nowrap',
  verticalAlign: 'middle',
  ...toneRules(theme.maker.lozenge),
}));

export const LozengeText = styled('span')({ overflow: 'hidden', textOverflow: 'ellipsis' });

export const LozengeDot = styled('span')({
  flex: 'none',
  width: 6,
  height: 6,
  borderRadius: '50%',
  background: 'currentColor',
});

export const LozengeIcon = styled('span')({
  display: 'inline-flex',
  flex: 'none',
  '& svg': { width: 12, height: 12 },
});
