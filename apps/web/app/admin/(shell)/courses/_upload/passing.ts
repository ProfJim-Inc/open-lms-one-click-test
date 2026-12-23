/** Why nothing is moving right now. It carries on by itself in every case. */
export type Waiting = 'offline' | 'server' | 'storage';

// Nothing about the file is wrong in these: the same call may well work a moment later.
const PASSING: ReadonlyMap<string, Waiting> = new Map([
  ['unreachable', 'offline'],
  ['storage_unavailable', 'storage'],
  ['auth_unavailable', 'server'],
  ['internal', 'server'],
  ['unexpected', 'server'],
  ['blocked', 'server'],
]);
const BLOCKED_TRIES = 5;

export const reasonOf = (code: string): Waiting => PASSING.get(code) ?? 'server';

/**
 * Says of each refusal in turn whether to try again. A proxy that refuses may only be starting,
 * so it gets a few tries; one that means it would refuse for ever.
 */
export function createPatience(): (code: string) => boolean {
  let blocked = 0;
  return (code) => {
    blocked = code === 'blocked' ? blocked + 1 : 0;
    return PASSING.has(code) && blocked < BLOCKED_TRIES;
  };
}
