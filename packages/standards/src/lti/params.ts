/** Form or query parameters as Express hands them over: a string, a list, or nothing. */
export type Params = Readonly<Record<string, unknown>>;

// A repeated parameter arrives as a list; it is treated as missing rather than picking one.
export const one = (params: Params, name: string): string | undefined => {
  const value = params[name];
  return typeof value === 'string' && value !== '' ? value : undefined;
};
