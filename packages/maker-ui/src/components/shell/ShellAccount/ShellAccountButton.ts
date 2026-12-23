import { styled } from '@mui/material/styles';
import { focusRing, quick, resetButton } from '../../internal';

/**
 * The account slot's menu trigger: wrap `ShellAccount` in it and pass it to `Menu` `renderTrigger`.
 * Tertiary wash on the page; tile wash on the teal phone bar; v14 `.me` gold ring at the sidebar's foot.
 */
export const ShellAccountButton = styled('button')(({ theme }) => {
  const { surface, rail, scale, corner, space } = theme.maker;
  return {
    ...resetButton,
    minWidth: 0,
    padding: `${space.xxs}px ${space.xs}px ${space.xxs}px ${space.xxs}px`,
    borderRadius: corner.pill,
    transition: quick(theme, ['background-color', 'box-shadow']),
    '&:hover, &[aria-expanded="true"]': { background: surface.tertiaryHover },
    '&:focus-visible': focusRing(theme),
    '[data-layout="phone"] &': { padding: 0 },
    '[data-layout="phone"] &:hover, [data-layout="phone"] &[aria-expanded="true"]': {
      background: rail.tileHover,
    },
    '[data-layout="phone"] &:focus-visible': focusRing(theme, 'onDark'),
    '[data-on-rail] &': { padding: 0 },
    '[data-on-rail] &:hover, [data-on-rail] &[aria-expanded="true"]': {
      background: 'none',
      boxShadow: `0 0 0 2px ${scale.gold['400']}`,
    },
    '[data-on-rail] &:focus-visible': { ...focusRing(theme, 'onDark'), outlineOffset: 3 },
  };
});
