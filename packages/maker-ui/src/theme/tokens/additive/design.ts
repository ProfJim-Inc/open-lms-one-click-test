// Colours of the final admin design (`maker-vars.css`) that maker-tokens.json does not name.
export const designColour = {
  paper500: '#F2E7D2',
  goldSheen: { top: '#F6DF94', bottom: '#F3D57E' },
  edgeFrost: 'rgba(143, 134, 114, 0.42)',
  edgeGlass: 'rgba(16, 81, 90, 0.22)',
  glass: 'rgba(247, 244, 241, 0.4)',
  glassInset: 'rgba(255, 255, 255, 0.5)',
  scrimSoft: 'rgba(26, 29, 28, 0.42)',
} as const;

// Steps the Maker app has and the JSON lacks: 2, 48 and 64px spacing, a 20px corner.
export const extraStep = { space: { hair: 2, xxl: 48, xxxl: 64 }, corner: { panel: 20 } } as const;
