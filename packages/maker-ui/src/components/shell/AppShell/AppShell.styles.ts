import { styled, type CSSObject, type Theme } from '@mui/material/styles';
import { focusRing, visuallyHidden } from '../../internal';
import { SHORT_SCREEN } from '../../../theme/tokens/additive/breakpoints';
import { safeSide } from './shellMedia';
import { SHELL_HEIGHT } from './Sidebar.styles';

const light = (size: string, at: string, color: string, share: number): string =>
  `radial-gradient(${size} at ${at}, color-mix(in srgb, ${color} ${share}%, transparent), transparent 100%)`;

// The final admin flow's ground: soft teal and gold light on cream, at the top of the page. A little
// weaker than drawn, so gold small print keeps 4.5:1 where two lights meet.
function wash({ maker }: Theme): string {
  const [teal, gold] = [maker.scale.teal['300'], maker.scale.gold['400']];
  return [
    light('620px 520px', '30% 300px', teal, 12),
    light('680px 480px', '62% 620px', gold, 13),
    light('560px 560px', '94% 360px', teal, 11),
    maker.surface.page,
  ].join(', ');
}

// Three lights would lie over each other on a phone.
function phoneWash({ maker }: Theme): string {
  return [
    light('420px 380px', '10% 160px', maker.scale.teal['300'], 12),
    light('460px 420px', '90% 620px', maker.scale.gold['400'], 12),
    maker.surface.page,
  ].join(', ');
}

// Sidebar column (panel + 16px frame) beside the topbar and main; phone stacks them.
export const ShellRoot = styled('div')(({ theme }) => {
  const { frame, sidebarWidth, railWidth } = theme.maker.additive.shell;
  const columns = (width: number): string => `${width + frame * 2}px minmax(0, 1fr)`;
  return {
    position: 'relative',
    display: 'grid',
    gridTemplateColumns: columns(sidebarWidth),
    gridTemplateRows: 'auto minmax(0, 1fr)',
    gridTemplateAreas: '"side top" "side main"',
    minHeight: SHELL_HEIGHT,
    '&[data-layout="rail"]': { gridTemplateColumns: columns(railWidth) },
    // DS `.cs-ground-pattern` (tokens/grounds.css): the image repeated down the page, and a mirrored
    // copy masked in at each tile edge so the repeats don't show a seam.
    '&[data-ground="pattern"]': {
      isolation: 'isolate',
      background: theme.maker.surface.page,
      '&::before, &::after': {
        content: '""',
        position: 'absolute',
        inset: 0,
        zIndex: -1,
        pointerEvents: 'none',
        backgroundImage: 'var(--maker-ground-image)',
        backgroundSize: '100% auto',
        backgroundRepeat: 'repeat-y',
      },
      '&::after': {
        transform: 'scaleY(-1)',
        maskImage: theme.maker.additive.shell.groundSeamMask,
        WebkitMaskImage: theme.maker.additive.shell.groundSeamMask,
      },
    },
    '&[data-ground="wash"]': { background: wash(theme) },
    '&[data-ground="wash"][data-layout="phone"]': { background: phoneWash(theme) },
    '&[data-layout="phone"]': {
      gridTemplateColumns: 'minmax(0, 1fr)',
      gridTemplateRows: 'auto auto minmax(0, 1fr)',
      gridTemplateAreas: '"top" "tools" "main"',
    },
  };
});

/** The gap between a page's blocks, set under the phone bar; elsewhere the page keeps its own. */
export const PAGE_GAP = '--maker-page-gap';

// The final admin flow's page: a large title and air between the blocks. A phone keeps its own.
function besideRail(theme: Theme): CSSObject {
  const { gap, titleSize, titleLine } = theme.maker.additive.shell.wide;
  return {
    [PAGE_GAP]: `${gap}px`,
    [theme.breakpoints.up('md')]: {
      '& [data-page-title]': { fontSize: titleSize, lineHeight: titleLine },
    },
  };
}

// v14 `main` page frame: 48 / fluid gutter / 72; tighter under a topbar. Under the phone bar it has
// its own frame and is the `page` container, so a page can ask how wide its content is.
export const ShellMain = styled('main')(({ theme }) => {
  const { page, gutter, contentMax } = theme.maker.additive.shell;
  const { phone, short } = page;
  return {
    gridArea: 'main',
    minWidth: 0,
    boxSizing: 'border-box',
    padding: `${page.top}px max(${gutter}, (100% - ${contentMax}px) / 2) ${page.bottom}px`,
    '& [data-page-title]': { color: theme.maker.scale.teal['700'] },
    '[data-layout]:not([data-layout="phone"]) > &': besideRail(theme),
    '&:focus': { outline: 'none' },
    '&:focus-visible': focusRing(theme),
    '[data-topbar="true"] > &': { paddingTop: page.topUnderBar },
    '[data-layout="phone"] > &': {
      containerType: 'inline-size',
      containerName: 'page',
      [PAGE_GAP]: `${phone.gap}px`,
      padding: `${phone.top}px ${safeSide('right', phone.side)} ${phone.bottom}px ${safeSide('left', phone.side)}`,
      '@media (max-width: 360px)': {
        paddingInline: `${safeSide('left', phone.sideSmall)} ${safeSide('right', phone.sideSmall)}`,
      },
      [SHORT_SCREEN]: {
        [PAGE_GAP]: `${short.gap}px`,
        padding: `${short.top}px ${safeSide('right', short.side)} ${short.bottom}px ${safeSide('left', short.side)}`,
      },
    },
  };
});

// Visually hidden until focused, then pinned top-left of the shell above everything.
export const SkipLinkRoot = styled('a')(({ theme }) => {
  const { surface, text, corner, shadows, space } = theme.maker;
  return {
    ...theme.typography.label,
    ...visuallyHidden,
    zIndex: theme.zIndex.tooltip + 1,
    borderRadius: corner.controlMd,
    background: surface.overlay,
    boxShadow: shadows.popover,
    color: text.link,
    textDecoration: 'none',
    '&:focus': {
      top: space.xs,
      left: space.xs,
      width: 'auto',
      height: 'auto',
      margin: 0,
      padding: `${space.sm}px ${space.md}px`,
      overflow: 'visible',
      clip: 'auto',
      ...focusRing(theme),
    },
  };
});
