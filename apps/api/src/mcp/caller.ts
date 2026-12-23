import { type Request, type Response } from 'express';
import { type Principal } from '../auth/principal.js';
import { type Log } from '../http/request-context.js';

/** The signed-in person behind one /mcp request, and that request. */
export interface Caller {
  principal: Principal;
  req: Request;
  res: Response;
  log: Log;
}
