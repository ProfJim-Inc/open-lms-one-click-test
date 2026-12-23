/** A stand-in for `next/headers`, steered from a test. */
export const request = {
  cookies: {} as Record<string, string>,
  headers: {} as Record<string, string>,
};

export const headersMock = {
  cookies: async () => ({
    get: (name: string) =>
      name in request.cookies ? { name, value: request.cookies[name] } : undefined,
  }),
  headers: async () => ({ get: (name: string) => request.headers[name] ?? null }),
};

export function resetRequest(): void {
  request.cookies = {};
  request.headers = {};
}
