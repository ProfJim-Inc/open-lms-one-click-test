/**
 * The product's default look, copied from the design tokens (packages/maker-ui, maker-tokens.json)
 * so the API does not load the design system. A test compares each value with its token.
 */
export const MAIL_THEME = {
  /** surface.action */
  primary: '#10515A',
  /** surface.actionHover */
  primaryHover: '#0B3E45',
  /** paper.white: a mail reads as a letter, on white, whatever the product's own page tone is */
  page: '#FFFFFF',
  /** text.primary */
  ink: '#1A1D1C',
  /** text.secondary */
  muted: '#5B605E',
  /** border.default */
  hairline: '#E4DED2',
  /** ink.900 */
  darkPage: '#1A1D1C',
  /** paper.50 */
  darkInk: '#FDFBF7',
  /** stone.300 */
  darkMuted: '#C9C2B2',
  /** ink.700 */
  darkHairline: '#3D4644',
} as const;

/** Where each default comes from, as a path into the token file. */
export const MAIL_THEME_TOKENS: Record<keyof typeof MAIL_THEME, string> = {
  primary: 'surface.action',
  primaryHover: 'surface.actionHover',
  page: 'paper.white',
  ink: 'text.primary',
  muted: 'text.secondary',
  hairline: 'border.default',
  darkPage: 'ink.900',
  darkInk: 'paper.50',
  darkMuted: 'stone.300',
  darkHairline: 'ink.700',
};

// No web font is loaded: a self-hosted install makes no request to anyone else's server.
export const MAIL_FONT = 'Inter, Arial, Helvetica, sans-serif';
