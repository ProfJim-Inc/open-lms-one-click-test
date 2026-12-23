import 'server-only';
import { AiCoach, AiCoachPicture, type AiCoachBody, type PictureBody } from '@open-lms/contracts';
import { callAdminApi, type ApiResult as AdminResult, type ApiSession } from './admin-call';
import { callApi, type ApiCallContext, type ApiResult } from './call';

const PATH = '/admin/ai-coach';
const PICTURE_PATH = '/admin/ai-coach/picture';

/** The organisation's coach, with an address a browser can load its picture from. */
export interface AiCoachView extends Omit<AiCoach, 'picture'> {
  picture: string | null;
}

// A new version is a new address, so no browser keeps showing the old picture.
export const coachViewOf = ({ picture, ...coach }: AiCoach): AiCoachView => ({
  ...coach,
  picture: picture && `/learner-api/me/coach-picture?v=${encodeURIComponent(picture.version)}`,
});

export const readAiCoach = (context?: ApiCallContext): Promise<ApiResult<AiCoach>> =>
  callApi({ method: 'GET', path: '/me/ai-coach', shape: AiCoach }, context);

export const readAiCoachPicture = (context?: ApiCallContext): Promise<ApiResult<AiCoachPicture>> =>
  callApi({ method: 'GET', path: '/me/ai-coach/picture', shape: AiCoachPicture }, context);

/** The saved coach for the page that changes it, which must know when it could not be read. */
export const readAiCoachToEdit = (session?: ApiSession): Promise<AdminResult<AiCoach>> =>
  callAdminApi({ path: '/me/ai-coach', shape: AiCoach }, session);

export const saveAiCoach = (
  body: AiCoachBody,
  session?: ApiSession,
): Promise<AdminResult<AiCoach>> =>
  callAdminApi({ method: 'PUT', path: PATH, body, shape: AiCoach }, session);

export const saveAiCoachPicture = (
  body: PictureBody,
  session?: ApiSession,
): Promise<AdminResult<AiCoach>> =>
  callAdminApi({ method: 'PUT', path: PICTURE_PATH, body, shape: AiCoach }, session);

export const removeAiCoachPicture = (session?: ApiSession): Promise<AdminResult<AiCoach>> =>
  callAdminApi({ method: 'DELETE', path: PICTURE_PATH, shape: AiCoach }, session);
