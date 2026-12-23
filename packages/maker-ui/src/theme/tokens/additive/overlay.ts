// Overlay sizes in px; source: v14 `dialog`, `dialog.wide`, `.drawer`, `.menu`, `.flag`, `.maker-tooltip`.
export const overlay = {
  dialogWidth: { sm: 400, md: 480, lg: 720, xl: 1100 },
  /** A dialog that only asks or tells. */
  askWidth: 440,
  drawerWidth: { sm: 400, md: 560, lg: 720 },
  menuMinWidth: 220,
  toastMaxWidth: 360,
  tooltipMaxWidth: 240,
  viewportGap: 16,
} as const;
