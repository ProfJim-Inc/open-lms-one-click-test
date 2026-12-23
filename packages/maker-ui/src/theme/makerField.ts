import type { MakerAdditiveTokens, MakerTokens } from './tokens';

// Semantic token groups components read from `theme.maker`.
export const MAKER_SEMANTIC_GROUPS = [
  'surface',
  'text',
  'border',
  'borderWidth',
  'ring',
  'status',
  'ai',
  'corner',
  'space',
  'controlHeight',
  'controlPaddingX',
  'iconSize',
  'shadows',
  'gradients',
  'focusRing',
  'motion',
  'rail',
  'input',
  'chip',
  'ground',
] as const;

// Primitive colour scales, kept for the rare role the semantic groups do not name.
export const MAKER_SCALE_GROUPS = [
  'teal',
  'gold',
  'ink',
  'stone',
  'paper',
  'error',
  'success',
] as const;

type SemanticGroup = (typeof MAKER_SEMANTIC_GROUPS)[number];
type ScaleGroup = (typeof MAKER_SCALE_GROUPS)[number];

/** Raw Maker tokens on `theme.maker`, so components read tokens and never literals. */
export type MakerThemeTokens = Omit<Pick<MakerTokens, SemanticGroup>, 'gradients' | 'shadows'> & {
  readonly gradients: MakerTokens['gradients'] & MakerAdditiveTokens['actionGradients'];
  readonly shadows: MakerTokens['shadows'] & MakerAdditiveTokens['actionShadows'];
  readonly lozenge: MakerAdditiveTokens['lozenge'];
  readonly scale: Pick<MakerTokens, ScaleGroup>;
  readonly additive: MakerAdditiveTokens;
};

function pick<K extends keyof MakerTokens>(
  t: MakerTokens,
  keys: readonly K[],
): Pick<MakerTokens, K> {
  return Object.fromEntries(keys.map((key) => [key, t[key]])) as Pick<MakerTokens, K>;
}

export function makerThemeTokens(t: MakerTokens, additive: MakerAdditiveTokens): MakerThemeTokens {
  return {
    ...pick(t, MAKER_SEMANTIC_GROUPS),
    // Additive action fills and shadows merge into the JSON groups; JSON keys stay as they are.
    gradients: { ...additive.actionGradients, ...t.gradients },
    shadows: { ...additive.actionShadows, ...t.shadows },
    lozenge: additive.lozenge,
    scale: pick(t, MAKER_SCALE_GROUPS),
    additive,
  };
}
