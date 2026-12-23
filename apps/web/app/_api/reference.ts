// A reference is shown on screen, so it is only ever a short run of plain characters.
const SAFE_REFERENCE = /^[A-Za-z0-9._:-]{1,64}$/;

/** A request id or error digest that is safe to show, or null. */
export function toSafeReference(value: unknown): string | null {
  return typeof value === 'string' && SAFE_REFERENCE.test(value) ? value : null;
}
