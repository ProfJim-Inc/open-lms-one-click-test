import json from '../maker-tokens.json';

const { stone, ink, teal, gold } = json;

// Lozenge tones; source: Maker app theme-maker/tokens.ts.
export const lozenge = {
  neutral: { bg: stone['200'], fg: ink['700'], border: stone['300'] },
  info: { bg: '#CFE3E2', fg: teal['800'], border: teal['200'] },
  success: { bg: '#DCE8CB', fg: '#435C1E', border: '#B7CB94' },
  warning: { bg: '#F1DFB6', fg: '#6B440C', border: gold['200'] },
  error: { bg: '#F2D2C7', fg: '#7E2815', border: '#E5AE9C' },
} as const;
