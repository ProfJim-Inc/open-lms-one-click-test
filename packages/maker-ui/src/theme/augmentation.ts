import type { TypographyStyle } from '@mui/material/styles';
import type { MakerThemeTokens } from './makerField';
import type { MakerAdditiveTypeRole } from './additiveTypography';
import type { MakerTypeAlias, MakerTypeRole } from './tokens';

// Maker roles that are not already MUI variants.
type MakerVariant = Exclude<MakerTypeRole | MakerTypeAlias, 'caption'> | MakerAdditiveTypeRole;
type MakerVariantStyles = Record<MakerVariant, TypographyStyle>;
type MakerVariantOptions = Partial<Record<MakerVariant, TypographyStyle>>;
type MakerVariantFlags = Record<MakerVariant, true>;

declare module '@mui/material/styles' {
  interface Theme {
    maker: MakerThemeTokens;
  }
  interface ThemeOptions {
    maker?: MakerThemeTokens;
  }
  // eslint-disable-next-line @typescript-eslint/no-empty-object-type -- MUI module augmentation
  interface TypographyVariants extends MakerVariantStyles {}
  // eslint-disable-next-line @typescript-eslint/no-empty-object-type -- MUI module augmentation
  interface TypographyVariantsOptions extends MakerVariantOptions {}
}

declare module '@mui/material/Typography' {
  // eslint-disable-next-line @typescript-eslint/no-empty-object-type -- MUI module augmentation
  interface TypographyPropsVariantOverrides extends MakerVariantFlags {}
}

// Maker's card variant names beside MUI's `elevation` and `outlined`. On a Card all draw flat.
declare module '@mui/material/Paper' {
  interface PaperPropsVariantOverrides {
    inset: true;
    raised: true;
    elevated: true;
  }
}

export {};
