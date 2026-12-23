const restriction = ({ packages = [], pathPattern, message }) => [
  ...(packages.length ? [{ group: packages.flatMap((name) => [name, `${name}/*`]), message }] : []),
  ...(pathPattern ? [{ regex: pathPattern, message }] : []),
];

const APPS = restriction({
  packages: ['@open-lms/web', '@open-lms/api'],
  pathPattern: '(^|/)apps/',
  message: 'Packages are shared building blocks and must not depend on an app.',
});

const API_APP = restriction({
  packages: ['@open-lms/api'],
  pathPattern: '(^|/)apps/api(/|$)',
  message: 'The web app talks to the API over HTTP only.',
});

const WEB_APP = restriction({
  packages: ['@open-lms/web'],
  pathPattern: '(^|/)apps/web(/|$)',
  message: 'The API must not depend on the web app.',
});

const DB = restriction({
  packages: ['@open-lms/db'],
  message: 'Only apps/api may use the database package.',
});

const INTERNAL_PACKAGES = restriction({
  packages: ['@open-lms/*'],
  message: 'contracts holds pure zod schemas and imports no other internal package.',
});

// A later entry replaces an earlier one's no-restricted-imports for the files it matches,
// so each narrower zone repeats the restrictions of the zone it sits inside.
const ZONES = [
  { files: ['packages/**'], forbid: [APPS] },
  { files: ['packages/contracts/**'], forbid: [APPS, INTERNAL_PACKAGES] },
  { files: ['packages/ui/**'], forbid: [APPS, DB] },
  { files: ['apps/web/**'], forbid: [API_APP, DB] },
  { files: ['apps/api/**'], forbid: [WEB_APP] },
];

export const boundaryConfigs = ZONES.map(({ files, forbid }) => ({
  files,
  rules: { 'no-restricted-imports': ['error', { patterns: forbid.flat() }] },
}));
