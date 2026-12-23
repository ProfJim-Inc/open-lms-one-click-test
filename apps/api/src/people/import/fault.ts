import { type ImportFileProblem } from '@open-lms/contracts';
import { ApiError } from '../../errors.js';

/** The file cannot be read at all. The message never quotes it. */
export const fileFault = (path: ImportFileProblem, message: string): ApiError =>
  new ApiError('validation_failed', 'The file cannot be read', [{ path, message }]);
