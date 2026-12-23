import { ApiError } from '../errors.js';

/** `label`: what people call the kind of course. */
export const contentOff = (label: string): ApiError =>
  new ApiError('content_unavailable', `${label} courses are not set up on this server`);
