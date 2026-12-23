import { z } from 'zod';
import { Permission, UnitPermission } from './access.js';

export const ERROR_CODES = [
  'unauthenticated',
  'forbidden',
  'not_registered',
  'email_not_verified',
  'deactivated',
  'not_found',
  'validation_failed',
  'bad_json',
  'payload_too_large',
  'query_too_broad',
  'conflict',
  'modules_changed',
  'module_full',
  'course_full',
  'item_not_openable',
  'library_item_unavailable',
  'notice_outdated',
  'not_enrolled',
  'course_not_published',
  'launch_superseded',
  'precondition_failed',
  'package_refused',
  'content_unavailable',
  'too_many_requests',
  'launch_unavailable',
  'storage_unavailable',
  'unsupported_video',
  'video_unreadable',
  'playback_expired',
  'auth_unavailable',
  'provider_unavailable',
  'lti_unavailable',
  'internal',
] as const;
export const ErrorCode = z.enum(ERROR_CODES);
export type ErrorCode = z.infer<typeof ErrorCode>;

export const ErrorDetail = z.object({ path: z.string(), message: z.string() });
export type ErrorDetail = z.infer<typeof ErrorDetail>;

/** The one shape every failed request answers with. */
export const ErrorBody = z.object({
  error: z.object({
    code: ErrorCode,
    message: z.string(),
    details: z.array(ErrorDetail).optional(),
    requestId: z.string(),
  }),
});
export type ErrorBody = z.infer<typeof ErrorBody>;

/** A role the person holds over one unit and everything below it, with what it gives there. */
export const UnitRoleHeld = z.object({
  orgUnitId: z.guid(),
  role: z.string(),
  permissions: z.array(UnitPermission),
});
export type UnitRoleHeld = z.infer<typeof UnitRoleHeld>;

export const AdminNeedsCode = z.enum(['local', 'school']);
export type AdminNeedsCode = z.infer<typeof AdminNeedsCode>;

export const MeResponse = z.object({
  id: z.guid(),
  organisationId: z.guid(),
  email: z.string(),
  displayName: z.string().nullable(),
  roles: z.array(z.string()),
  permissions: z.array(Permission),
  /** Left out when the person holds no role over a unit. `permissions` above never includes these. */
  unitRoles: z.array(UnitRoleHeld).optional(),
  /**
   * Set when a role that needs a one-time code is left out of `roles` because this sign-in did not
   * prove one: `school` for a sign-in through a school's or company's own page, else `local`.
   */
  adminNeedsCode: AdminNeedsCode.optional(),
});
export type MeResponse = z.infer<typeof MeResponse>;
