import type { NextRequest } from 'next/server';

const HEADER = 'x-lms-admin-home';

/** Tells the admin layout, which cannot see the address, that this request is for Home itself. */
export function markAdminHome(request: NextRequest): void {
  request.headers.delete(HEADER);
  if (request.nextUrl.pathname === '/admin') {
    request.headers.set(HEADER, '1');
  }
}

export const isAdminHome = (headers: Pick<Headers, 'get'>): boolean => headers.get(HEADER) !== null;
