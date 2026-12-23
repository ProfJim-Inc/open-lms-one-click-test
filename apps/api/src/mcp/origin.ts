import { type Request, type Response } from 'express';
import { type Log } from '../http/request-context.js';
import { logRefusedOrigin } from './events.js';
import { rpcError } from './json-rpc.js';

export interface OriginPolicy {
  allowedOrigins: readonly string[];
  log: Log;
}

const hostOf = (origin: string): string | null =>
  URL.canParse(origin) ? new URL(origin).host : null;

// Ours, not the SDK's enableDnsRebindingProtection: that is deprecated and skips an empty list.
/**
 * Refuses a browser page from an origin the install did not allow, so a DNS-rebound page cannot
 * reach /mcp; the MCP spec requires this. Assistants' connectors call server to server and send
 * no Origin, so they pass. Answers 403 and returns true when it refused.
 */
export function refuseForeignOrigin(req: Request, res: Response, policy: OriginPolicy): boolean {
  const origin = req.get('origin');
  if (origin === undefined || policy.allowedOrigins.includes(origin)) {
    return false;
  }
  logRefusedOrigin(policy.log, res, hostOf(origin));
  res.status(403).json(rpcError(-32000, 'Origin not allowed'));
  return true;
}
