// Action fills, shadows and edge the Maker JSON lacks; source: Maker app theme-maker/tokens.ts.
export const actionGradients = {
  actionSecondary: 'linear-gradient(180deg, #FFFFFF 0%, #F8F3EA 100%)',
  actionSecondaryHover: 'linear-gradient(180deg, #FFFFFF 0%, #FCF9F3 100%)',
  actionSecondaryPressed: 'linear-gradient(180deg, #ECE3D2 0%, #F4EEE4 100%)',
  actionDanger: 'linear-gradient(180deg, #B0402A 0%, #A4361F 100%)',
  actionDangerHover: 'linear-gradient(180deg, #B84630 0%, #AC3B23 100%)',
  actionDangerPressed: 'linear-gradient(180deg, #6E2313 0%, #8A2C18 100%)',
} as const;

export const actionShadows = {
  actionSecondary:
    'inset 0 1px 0 rgba(255, 255, 255, 0.95), 0 6px 14px -6px rgba(126, 95, 44, 0.26)',
  actionSecondaryHover:
    'inset 0 1px 0 rgba(255, 255, 255, 0.95), 0 10px 24px -8px rgba(126, 95, 44, 0.36)',
  actionSecondaryPressed: 'inset 0 2px 4px rgba(126, 95, 44, 0.22)',
  actionDanger: 'inset 0 1px 0 rgba(255, 255, 255, 0.16), 0 6px 14px -6px rgba(164, 54, 31, 0.45)',
  actionDangerHover:
    'inset 0 1px 0 rgba(255, 255, 255, 0.16), 0 10px 24px -8px rgba(164, 54, 31, 0.5)',
} as const;

// Danger button edge (error 900); the JSON error scale stops at 800.
export const actionBorder = {
  danger: '#6E2313',
} as const;
