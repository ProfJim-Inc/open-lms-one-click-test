import { styled } from '@mui/material/styles';

// Identifiers (prompt keys, ids) in a monospace stack; size and colour from Maker's text roles.
export const MONO_FONT = 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';

export const InlineCodeRoot = styled('code', {
  shouldForwardProp: (prop) => prop !== 'size',
})<{ size: 'sm' | 'md' }>(({ theme, size }) => ({
  ...(size === 'md' ? theme.typography.bodySm : theme.typography.caption),
  fontFamily: MONO_FONT,
  color: theme.maker.text.secondary,
  overflowWrap: 'anywhere',
}));
