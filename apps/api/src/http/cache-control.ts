interface Cached {
  method: string;
  path: string;
  access: unknown;
  cacheControl?: string;
}

// Thrown while routes are declared, so a wrong rule stops the app before it serves anything.
// A shared cache, such as a customer's proxy, may hand a `public` answer to the next caller
// without asking the API, so an answer that depends on who is signed in must never be one.
export function checkCacheControl(route: Cached): void {
  if (route.cacheControl?.startsWith('public') && route.access !== 'public') {
    throw new Error(
      `${route.method.toUpperCase()} ${route.path}: only a public route can be cached as public`,
    );
  }
}
