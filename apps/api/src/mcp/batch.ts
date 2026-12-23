import { type Caller } from './caller.js';
import { logRefusedBatch } from './events.js';
import { rpcError } from './json-rpc.js';

/**
 * Refuses a JSON-RPC batch: the current MCP spec dropped batching, and one POST must not fan out
 * into many tool calls, each loading the caller again. Answers 400 and returns true when refused.
 */
export function refuseBatch(caller: Caller, body: unknown): boolean {
  if (!Array.isArray(body)) {
    return false;
  }
  logRefusedBatch(caller);
  const message = 'Batches are not supported: send one JSON-RPC message per POST';
  caller.res.status(400).json(rpcError(-32600, message));
  return true;
}
