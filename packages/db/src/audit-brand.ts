/** Records of a changed brand say who and when. The colors and pictures are not kept in them. */
export interface BrandAudit {
  'brand.look_changed': Record<string, never>;
  'brand.logo_changed': Record<string, never>;
  'brand.logo_removed': Record<string, never>;
  'brand.background_changed': Record<string, never>;
  'brand.background_removed': Record<string, never>;
}

const none = (): Record<string, never> => ({});

export const BRAND_DETAILS = {
  'brand.look_changed': none,
  'brand.logo_changed': none,
  'brand.logo_removed': none,
  'brand.background_changed': none,
  'brand.background_removed': none,
};

export const BRAND_TARGETS = {
  'brand.look_changed': 'organisation',
  'brand.logo_changed': 'organisation',
  'brand.logo_removed': 'organisation',
  'brand.background_changed': 'organisation',
  'brand.background_removed': 'organisation',
} as const satisfies Record<keyof BrandAudit, string>;
