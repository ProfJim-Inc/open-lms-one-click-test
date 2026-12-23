import type { JWTPayload } from 'jose';

export const ASSISTANT_SCOPE = 'mcp:read';

export function assistantClient(azp: unknown): 'claude' | 'chatgpt' | undefined {
  if (azp === 'lms-claude') {
    return 'claude';
  }
  if (azp === 'lms-chatgpt') {
    return 'chatgpt';
  }
  return undefined;
}

function hasReadScope(scope: unknown): boolean {
  return typeof scope === 'string' && scope.split(' ').includes(ASSISTANT_SCOPE);
}

/** Web tokens may use the historical azp fallback. Assistant tokens must target one resource. */
export function acceptsGrant(payload: JWTPayload, audience: string, assistant = false): boolean {
  const audiences = [payload.aud ?? []].flat();
  const registered = assistantClient(payload.azp) !== undefined;
  const scoped = hasReadScope(payload.scope);
  if (assistant) {
    return registered && scoped && audiences.length === 1 && audiences[0] === audience;
  }
  if (registered || scoped) {
    return false;
  }
  return audiences.includes(audience) || payload.azp === audience;
}
