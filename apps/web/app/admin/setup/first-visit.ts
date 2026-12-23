const YEAR_S = 60 * 60 * 24 * 365;

/** The cookie that says this browser has met the organisation's setup. */
export const setupOpenedCookie = (organisationId: string): string =>
  `lms_setup_opened_${organisationId}`;

/**
 * Remembers the visit in a cookie, so the server can tell before it draws anything whether to open
 * setup by itself (see `_guard/open-setup.ts`).
 */
export function rememberVisit(organisationId: string): void {
  const secure = window.location.protocol === 'https:' ? '; Secure' : '';
  document.cookie = `${setupOpenedCookie(organisationId)}=1; Path=/; Max-Age=${YEAR_S}; SameSite=Lax${secure}`;
}
