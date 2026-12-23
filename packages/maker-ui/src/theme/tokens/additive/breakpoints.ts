// Layout breakpoints in px (v14 media queries).
/**
 * A phone on its side: wide, but too short for tall chrome. The spec's "short" screen; under 560
 * wide the phone layout applies instead.
 */
export const SHORT_SCREEN = '@media (max-height: 499.95px) and (min-width: 560px)';

export const breakpoints = { xs: 0, sm: 560, md: 760, lg: 1080, xl: 1180 } as const;
