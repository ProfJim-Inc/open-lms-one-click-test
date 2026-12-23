import json from '../maker-tokens.json';

const { teal } = json;

// App shell frame sizes: v14 rail, phone bar and page frame; the phone and short-screen sizes of the
// LMS admin flow's phone boards. See TOKENS.md.
export const shell = {
  frame: 16,
  railWidth: 90,
  railItemWidth: 74,
  sidebarWidth: 256,
  wideMin: 1400,
  topbarHeight: 64,
  phoneBarHeight: 56,
  phoneBarHeightShort: 48,
  shortMax: 499.95,
  drawerWidth: 320,
  drawerWidthShort: 520,
  drawerRowHeight: 52,
  flyoutWidth: 320,
  // DS grounds.css: fades the mirrored ground copy in at each tile edge.
  groundSeamMask:
    'repeating-linear-gradient(180deg, #000 0, transparent 12%, transparent 88%, #000 100%)',
  gutter: 'clamp(24px, 2.5vw, 48px)',
  /** The final admin flow's page: its content stops growing here and stays in the middle. */
  contentMax: 1128,
  /** The final admin flow's page title and the gap between a page's blocks, beside the rail. */
  wide: { titleSize: 44, titleLine: 1.1, gap: 36 },
  page: {
    top: 48,
    topUnderBar: 24,
    bottom: 72,
    phone: { top: 24, side: 20, sideSmall: 16, bottom: 40, gap: 24 },
    short: { top: 18, side: 24, bottom: 28, gap: 18 },
  },
  // Words on the menu. Apart from `text.onAction`, so a brand with a pale button keeps them light.
  onRail: '#FDFBF7',
  // The phone's bar from top to bottom, and the tile behind the mark: parts of the menu too.
  rail: { barTop: teal['600'], barBottom: teal['700'], mark: teal['300'] },
  railLabel: { fontSize: 12, lineHeight: 1.2 },
  badge: { size: 18, fontSize: 11 },
  pageTitleCompact: { fontSize: 28, letterSpacing: -0.84 },
} as const;
