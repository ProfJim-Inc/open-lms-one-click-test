import tokensJson from './maker-tokens.json';
import { makerAdditiveTokens } from './additive';

type DeepReadonly<T> = T extends object ? { readonly [K in keyof T]: DeepReadonly<T[K]> } : T;

/** Shape of `maker-tokens.json`, the Maker source of truth. */
export type MakerTokens = DeepReadonly<typeof tokensJson>;

/** Typed Maker tokens, copied verbatim from the design system. */
export const makerTokens: MakerTokens = tokensJson;

export type MakerTypeRole = keyof MakerTokens['typography'];
export type MakerTypeAlias = keyof MakerTokens['typographyVariants'];
export type MakerTypeSpec = MakerTokens['typography'][MakerTypeRole];

export { makerAdditiveTokens };
export type { MakerAdditiveTokens } from './additive';
