import { type Request } from 'express';
import { ApiError } from '../../errors.js';

export const notValid = (path: string, message: string): ApiError =>
  new ApiError('validation_failed', 'Some of the input is not valid', [{ path, message }]);

/** A parameter of the query, or undefined when it is not there. Given twice, it is refused. */
export function parameter(req: Request, name: string): string | undefined {
  const value: unknown = req.query[name];
  if (value !== undefined && typeof value !== 'string') {
    throw notValid(name, 'Give it once');
  }
  return value;
}

export function neededParameter(req: Request, name: string): string {
  const value = parameter(req, name);
  if (!value) {
    throw notValid(name, 'It is needed');
  }
  return value;
}
