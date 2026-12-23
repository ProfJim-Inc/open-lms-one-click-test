import { type Response } from 'express';
import { failureFields } from '../errors.js';
import { toApiError } from '../http/error-handler.js';
import { requestIdOf, type Log } from '../http/request-context.js';
import { type Caller } from './caller.js';

// The MCP log lines hold ids, codes, counts and, for a failure, its reason without SQL or values.
// Arguments, results, tool lists, names and emails can be personal, so none of them is logged.

function logAs(caller: Caller, failed: boolean, msg: string, fields: Record<string, unknown>) {
  caller.log({
    level: failed ? 'error' : 'info',
    msg,
    userId: caller.principal.id,
    reqId: requestIdOf(caller.res),
    ...fields,
  });
}

/** One line per tool call: the tool, status and, on failure, the error code and reason. */
export function logToolCall(caller: Caller, fields: Record<string, unknown>): void {
  const failed = typeof fields.status === 'number' && fields.status >= 500;
  logAs(caller, failed, 'mcp tool call', fields);
}

/** One line per tool list: how many tools the caller was offered. */
export function logToolList(caller: Caller, tools: number): void {
  logAs(caller, false, 'mcp tools listed', { tools });
}

/** One line when /mcp refuses a JSON-RPC batch: the caller and request id alone. */
export function logRefusedBatch(caller: Caller): void {
  logAs(caller, false, 'mcp batch refused', {});
}

/** One line when /mcp refuses a browser page's Origin: its host alone, never a path or query. */
export function logRefusedOrigin(log: Log, res: Response, host: string | null): void {
  log({ level: 'info', msg: 'mcp origin refused', reqId: requestIdOf(res), host });
}

/** One line when an assistant asks for its client ID: which one it got, or that it got none. */
export function logClientRequest(log: Log, res: Response, client: string | undefined): void {
  const msg = client ? 'mcp client given' : 'mcp client refused';
  log({ level: 'info', msg, reqId: requestIdOf(res), client });
}

/** One line when /mcp turns someone away: the code and reason, by subject since nobody is signed in. */
export function logRefusedSignIn(log: Log, res: Response, err: unknown): void {
  const known = toApiError(err);
  log({
    level: known.status >= 500 ? 'error' : 'info',
    msg: 'mcp sign-in refused',
    reqId: requestIdOf(res),
    code: known.code,
    ...failureFields(known),
  });
}
