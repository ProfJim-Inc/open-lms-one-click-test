// Finds values a reader could take for a real person's address or a working token. Looks only
// where a document carries sample values: examples, defaults, and fixed or listed values.
const CARRIERS = new Set(['example', 'examples', 'default', 'const', 'enum']);
const EMAIL = /[A-Za-z0-9._%+-]+@([A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*)/g;
// Names kept for documentation and tests (RFC 2606, RFC 6761): nobody can own or receive there.
const RESERVED = /(^|\.)(example\.(com|org|net)|example|test|invalid|localhost)$/i;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TOKENS = [/eyJ[A-Za-z0-9_-]{8,}/, /\bBearer\s+\S{8,}/i, /[A-Za-z0-9+/_=-]{32,}/];

function looksReal(text: string): boolean {
  const addresses = [...text.matchAll(EMAIL)];
  if (addresses.some(([, domain]) => !RESERVED.test(domain))) {
    return true;
  }
  return !UUID.test(text) && TOKENS.some((token) => token.test(text));
}

function textsIn(node: unknown): string[] {
  if (typeof node === 'string') {
    return [node];
  }
  if (node === null || typeof node !== 'object') {
    return [];
  }
  return Object.values(node).flatMap(textsIn);
}

export function unsafeValues(node: unknown, carried = false): string[] {
  if (carried) {
    return textsIn(node).filter(looksReal);
  }
  if (node === null || typeof node !== 'object') {
    return [];
  }
  return Object.entries(node).flatMap(([key, value]) =>
    unsafeValues(value, !Array.isArray(node) && CARRIERS.has(key)),
  );
}
