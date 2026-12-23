import 'server-only';
import { Brand, BrandPicture, type BrandLook, type PictureBody } from '@open-lms/contracts';
import { cache } from 'react';
import { callAdminApi, type ApiResult as AdminResult, type ApiSession } from './admin-call';
import { callApi, type ApiCallContext, type ApiResult } from './call';

export type PictureKind = 'logo' | 'background';

/** How the organisation looks, with addresses a browser can load its pictures from. */
export interface BrandView {
  look: BrandLook | null;
  logo: string | null;
  background: string | null;
}

const PLAIN: BrandView = { look: null, logo: null, background: null };

// A new version is a new address, so no browser keeps showing the old picture.
const addressOf = (kind: PictureKind, picture: { version: string } | null): string | null =>
  picture && `/learner-api/me/${kind}?v=${encodeURIComponent(picture.version)}`;

export const viewOf = ({ look, logo, background }: Brand): BrandView => ({
  look,
  logo: addressOf('logo', logo),
  background: addressOf('background', background),
});

export const readBrand = (context?: ApiCallContext): Promise<ApiResult<Brand>> =>
  callApi({ method: 'GET', path: '/me/brand', shape: Brand }, context);

export const readPicture = (
  kind: PictureKind,
  context?: ApiCallContext,
): Promise<ApiResult<BrandPicture>> =>
  callApi({ method: 'GET', path: `/me/brand/${kind}`, shape: BrandPicture }, context);

/**
 * The organisation's own look. Colors and pictures are never worth a failed page, so an API that
 * cannot answer gives the standard look.
 */
export const loadBrand = cache(async (): Promise<BrandView> => {
  const brand = await readBrand();
  return brand.ok ? viewOf(brand.data) : PLAIN;
});

/** The saved look for the page that changes it, which must know when it could not be read. */
export const readBrandToEdit = (session?: ApiSession): Promise<AdminResult<Brand>> =>
  callAdminApi({ path: '/me/brand', shape: Brand }, session);

export const saveLook = (body: BrandLook, session?: ApiSession): Promise<AdminResult<Brand>> =>
  callAdminApi({ method: 'PUT', path: '/admin/brand/look', body, shape: Brand }, session);

export const savePicture = (
  kind: PictureKind,
  body: PictureBody,
  session?: ApiSession,
): Promise<AdminResult<Brand>> =>
  callAdminApi({ method: 'PUT', path: `/admin/brand/${kind}`, body, shape: Brand }, session);

export const removePicture = (
  kind: PictureKind,
  session?: ApiSession,
): Promise<AdminResult<Brand>> =>
  callAdminApi({ method: 'DELETE', path: `/admin/brand/${kind}`, shape: Brand }, session);
