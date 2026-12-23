// Recharts line marks: 2px stroke, no resting dots, a 4px dot on hover, dashed cursor.
export const LINE_STYLE = {
  strokeWidth: 2,
  activeDot: { r: 4, strokeWidth: 0 },
  cursor: { strokeDasharray: '3 3' },
} as const;
