import { z } from 'zod';

/** What a brand picture may be. No SVG: it can carry scripts. */
export const PICTURE_TYPES = ['image/webp', 'image/jpeg', 'image/png'] as const;
export const PictureType = z.enum(PICTURE_TYPES);
export type PictureType = z.infer<typeof PictureType>;

/** The largest picture kept. In base64 it still fits the API's 1 MB limit on a body. */
export const PICTURE_MAX_BYTES = 600 * 1024;
const BASE64_MAX = Math.ceil(PICTURE_MAX_BYTES / 3) * 4;

/** Sets the logo, or the picture behind the learner screens. `data` is the file in base64. */
export const PictureBody = z.strictObject({
  contentType: PictureType,
  data: z.base64().min(1).max(BASE64_MAX),
});
export type PictureBody = z.infer<typeof PictureBody>;

/** `#RRGGBB` and nothing else: these end up in style sheets. */
export const BrandColor = z
  .string()
  .regex(/^#[0-9a-f]{6}$/i, 'must be a color such as #10515A')
  .toUpperCase();

/** The organisation's colors. Every other color of its pages is worked out from these two. */
export const BrandLook = z.strictObject({ mainColor: BrandColor, accentColor: BrandColor });
export type BrandLook = z.infer<typeof BrandLook>;

const PictureVersion = z.object({ version: z.uuid() });

/** How the organisation looks. `version` is new each time a picture changes. */
export const Brand = z.object({
  /** Null: never chosen, so the standard look. */
  look: BrandLook.nullable(),
  /** Null: the name of the install is written out. */
  logo: PictureVersion.nullable(),
  /** Null: the learner theme's own picture. */
  background: PictureVersion.nullable(),
});
export type Brand = z.infer<typeof Brand>;

export const BrandPicture = PictureVersion.extend({
  contentType: PictureType,
  data: z.base64(),
});
export type BrandPicture = z.infer<typeof BrandPicture>;
