type Env = Readonly<Record<string, string | undefined>>;

export interface ContentSettings {
  /**
   * The public origin course content is served from. With `*` as its first label, as in
   * `https://*.content.example.net`, each package has a host name of its own in that place.
   */
  origin: string;
  /** The origin of the LMS pages, the only ones that may frame content. */
  webOrigin: string;
  /** The most data the content of one attempt may keep, as JSON. */
  maxStateBytes: number;
}

const EACH = '*.';
const PACKAGE_LABEL = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}\./;

const hostOfOrigin = (origin: string): string => new URL(origin).hostname;

/** Whether packages are kept apart from one another, not only from the LMS. */
export const separatesPackages = ({ origin }: ContentSettings): boolean =>
  hostOfOrigin(origin).startsWith(EACH);

/** The origin one package plays from. */
export const originFor = (settings: ContentSettings, packageId: string): string =>
  separatesPackages(settings) ? settings.origin.replace(EACH, `${packageId}.`) : settings.origin;

/** The package a host name is for, when each has its own. */
export function packageOf(settings: ContentSettings, host: string): string | undefined {
  const own = hostOfOrigin(settings.origin);
  return PACKAGE_LABEL.test(host) && host.replace(PACKAGE_LABEL, EACH) === own
    ? host.slice(0, host.indexOf('.'))
    : undefined;
}

/** Whether a host name is one that content is served on. */
export const servesContent = (settings: ContentSettings, host: string): boolean =>
  separatesPackages(settings)
    ? packageOf(settings, host) !== undefined
    : host === hostOfOrigin(settings.origin);

const isUnder = (host: string, parent: string): boolean => host.endsWith(`.${parent}`);

/** Whether a host name lies among the packages' own without being one of them. */
export const isStrayName = (settings: ContentSettings, host: string): boolean =>
  separatesPackages(settings) &&
  packageOf(settings, host) === undefined &&
  isUnder(host.replace(/\.$/, ''), hostOfOrigin(settings.origin).slice(EACH.length));

class ContentSettingsError extends Error {}

const DEFAULT_MAX_DATA_MB = 10;

// All of it is read, run through the library and written again at every commit.
function maxStateBytes({ SCORM_MAX_DATA_MB: given }: Env): number {
  const megabytes = given ? Number(given) : DEFAULT_MAX_DATA_MB;
  if (!Number.isInteger(megabytes) || megabytes < 1 || megabytes > 100) {
    throw new ContentSettingsError('SCORM_MAX_DATA_MB must be a whole number from 1 to 100');
  }
  return megabytes * 1_000_000;
}

function originOf(name: string, value: string | undefined): URL {
  const url = value && URL.canParse(value) ? new URL(value) : undefined;
  if (!url || !/^https?:$/.test(url.protocol)) {
    throw new ContentSettingsError(`${name} must be set to an http(s) address`);
  }
  if (url.username || url.password || url.pathname !== '/' || url.search || url.hash) {
    throw new ContentSettingsError(`${name} must be an origin only, such as https://host.example`);
  }
  return url;
}

const hostOf = (value: string | undefined): string | undefined =>
  value && URL.canParse(value) ? new URL(value).hostname : undefined;

const isThisComputer = (host: string): boolean =>
  host === 'localhost' || isUnder(host, 'localhost') || /^127\.|^\[::1\]$/.test(host);

/**
 * Where course content is served, or undefined while that is not set up. Cookies do not tell
 * ports apart, and a page can set them for every name above its own, so content needs a host
 * name that is neither the LMS's nor one above or below it.
 */
export function contentSettings(env: Env): ContentSettings | undefined {
  if (!env.SCORM_CONTENT_ORIGIN) {
    return undefined;
  }
  const content = originOf('SCORM_CONTENT_ORIGIN', env.SCORM_CONTENT_ORIGIN);
  const web = originOf('LMS_WEB_URL', env.LMS_WEB_URL);
  const contentHost = content.hostname.replace(/^\*\./, '');
  if (contentHost.includes('*')) {
    throw new ContentSettingsError('SCORM_CONTENT_ORIGIN may have * only as its first label');
  }
  // The development default, left in place on a real domain.
  if (isThisComputer(contentHost) && !isThisComputer(web.hostname)) {
    throw new ContentSettingsError(
      'SCORM_CONTENT_ORIGIN is still a local address, which would send learners to their own computer',
    );
  }
  for (const [name, host] of Object.entries({ LMS_WEB_URL: web.hostname, ...ownHosts(env) })) {
    if (
      host &&
      (host === contentHost || isUnder(host, contentHost) || isUnder(contentHost, host))
    ) {
      throw new ContentSettingsError(
        `SCORM_CONTENT_ORIGIN must not share the host name of ${name}, or be above or below it`,
      );
    }
  }
  return {
    origin: content.origin,
    webOrigin: web.origin,
    maxStateBytes: maxStateBytes(env),
  };
}

const ownHosts = (env: Env) => ({
  LMS_PUBLIC_URL: hostOf(env.LMS_PUBLIC_URL),
  OIDC_ISSUER: hostOf(env.OIDC_ISSUER),
});
