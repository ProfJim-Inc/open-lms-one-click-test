/** Thrown for a value the LMS passed in that cmi5 does not allow: a mistake in the caller, not in content. */
export function refuse(message: string): never {
  throw new RangeError(message);
}

export function requireText(value: string, what: string): string {
  if (value === '') {
    refuse(`The ${what} must not be empty.`);
  }
  return value;
}
