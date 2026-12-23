import { actionBorder, actionGradients, actionShadows } from './actions';
import { appScale } from './appScale';
import { breakpoints } from './breakpoints';
import { card } from './card';
import { designColour, extraStep } from './design';
import { lozenge } from './lozenge';
import { motionExtras } from './motion';
import { overlay } from './overlay';
import { scrollbar } from './scrollbar';
import { shell } from './shell';
import { splash } from './splash';
import {
  colourThumb,
  fieldHover,
  filterActive,
  notice,
  skeleton,
  statTint,
  swatch,
} from './surfaces';
import { typeRoles } from './typography';

// Tokens added on top of maker-tokens.json, one file per category; see TOKENS.md.
export const makerAdditiveTokens = {
  statTint,
  breakpoints,
  actionGradients,
  actionShadows,
  actionBorder,
  lozenge,
  overlay,
  scrollbar,
  skeleton,
  swatch,
  colourThumb,
  fieldHover,
  filterActive,
  notice,
  shell,
  splash,
  typeRoles,
  motionExtras,
  card,
  appScale,
  designColour,
  extraStep,
} as const;

export type MakerAdditiveTokens = typeof makerAdditiveTokens;
