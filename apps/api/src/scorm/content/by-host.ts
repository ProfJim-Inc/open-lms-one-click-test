import { type IncomingMessage, type RequestListener } from 'node:http';
import { type ContentSettings, isStrayName, servesContent } from './settings.js';

/** The host name a request asks for, or an empty text when it names none. */
export function hostOf(req: IncomingMessage): string {
  const { host } = req.headers;
  return host !== undefined && URL.canParse(`http://${host}`)
    ? new URL(`http://${host}`).hostname
    : '';
}

/**
 * Two apps on one port, told apart by the host name asked for: course content answers on its own
 * and the API on every other, so neither has a route of the other's. The port is not looked at,
 * because a proxy may leave it out. A name among the packages' own that is none of theirs gets
 * neither: a wildcard leads it here, and the API has no business on it.
 */
export function splitByHost(
  settings: ContentSettings,
  content: RequestListener,
  api: RequestListener,
): RequestListener {
  return (req, res) => {
    const host = hostOf(req);
    if (isStrayName(settings, host)) {
      res.writeHead(404).end();
      return;
    }
    (servesContent(settings, host) ? content : api)(req, res);
  };
}
