import type { TypographyStyle, TypographyVariantsOptions } from '@mui/material/styles';
import type { MakerTokens, MakerTypeAlias, MakerTypeRole, MakerTypeSpec } from './tokens';

type MuiVariant =
  | 'h1'
  | 'h2'
  | 'h3'
  | 'h4'
  | 'h5'
  | 'h6'
  | 'subtitle1'
  | 'subtitle2'
  | 'body1'
  | 'body2'
  | 'button'
  | 'overline';

// Standard MUI variants rendered with the closest Maker role.
const MUI_VARIANT_ROLES: Readonly<Record<MuiVariant, MakerTypeRole>> = {
  h1: 'display',
  h2: 'pageTitle',
  h3: 'sectionTitle',
  h4: 'sectionHeader',
  h5: 'cardTitle',
  h6: 'label',
  subtitle1: 'bodyLg',
  subtitle2: 'label',
  body1: 'body',
  body2: 'bodySm',
  button: 'buttonMd',
  overline: 'eyebrow',
};

function px(value: number): string {
  return `${value}px`;
}

function textTransform(spec: MakerTypeSpec): TypographyStyle['textTransform'] {
  return 'textTransform' in spec && spec.textTransform === 'uppercase' ? 'uppercase' : undefined;
}

/** Converts one JSON typography role into CSS properties. */
export function typeStyle(spec: MakerTypeSpec, fontFamily: string): TypographyStyle {
  const transform = textTransform(spec);
  return {
    fontFamily,
    fontSize: px(spec.fontSize),
    fontWeight: spec.fontWeight,
    lineHeight: spec.lineHeight,
    letterSpacing: px(spec.letterSpacing),
    ...(transform ? { textTransform: transform } : {}),
  };
}

function mapEntries<K extends string, V>(keys: readonly K[], pick: (key: K) => V): Record<K, V> {
  return Object.fromEntries(keys.map((key) => [key, pick(key)])) as Record<K, V>;
}

/** Builds MUI typography: every Maker role, its aliases and the standard MUI variants. */
export function makerTypography(t: MakerTokens): TypographyVariantsOptions {
  const roleKeys = Object.keys(t.typography) as MakerTypeRole[];
  const aliasKeys = Object.keys(t.typographyVariants) as MakerTypeAlias[];
  const muiKeys = Object.keys(MUI_VARIANT_ROLES) as MuiVariant[];
  const roles = mapEntries(roleKeys, (key) => typeStyle(t.typography[key], t.fontFamily));
  const aliases = mapEntries(aliasKeys, (key) => roles[t.typographyVariants[key] as MakerTypeRole]);
  const mui = mapEntries(muiKeys, (key) => roles[MUI_VARIANT_ROLES[key]]);
  return {
    fontFamily: t.fontFamily,
    fontWeightRegular: t.fontWeight.regular,
    fontWeightMedium: t.fontWeight.medium,
    fontWeightBold: t.fontWeight.semibold,
    ...roles,
    ...aliases,
    ...mui,
    button: { ...mui.button, textTransform: 'none' },
  };
}
