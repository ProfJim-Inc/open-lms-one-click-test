const DEV_API_BASE_URL = 'http://localhost:4000';

/** The API's address from `API_BASE_URL`. Null in production when it is not set. */
export function apiBaseUrl(): string | null {
  const configured = process.env.API_BASE_URL?.trim();
  if (configured) {
    // Render hands out a private address as host:port, without a scheme.
    const address = configured.includes('://') ? configured : `http://${configured}`;
    return address.replace(/\/+$/, '');
  }
  return process.env.NODE_ENV === 'production' ? null : DEV_API_BASE_URL;
}
