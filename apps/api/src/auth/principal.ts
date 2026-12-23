import {
  needsCode,
  permissionsOf,
  unitPermissionsOf,
  type AdminNeedsCode,
  type Permission,
  type UnitRoleHeld,
} from '@open-lms/contracts';
import {
  findPersonBySubject,
  findPersonForSignIn,
  getMcpSettings,
  linkPersonToSubject,
  markSignedIn,
  type Database,
  type SignedInPerson,
} from '@open-lms/db';
import { ApiError } from '../errors.js';
import { silentLog, type Log } from '../http/request-context.js';
import { adminMfaRequired } from './settings.js';
import { type TokenClaims } from './token.js';

/** The person behind a request, with what they may do across their organisation. */
export interface Principal {
  id: string;
  organisationId: string;
  email: string;
  displayName: string | null;
  roles: string[];
  permissions: Permission[];
  /** Roles held over one unit and what is below it. Left out when there are none. */
  unitRoles?: UnitRoleHeld[];
  /** Set when an admin role is held but left out: this sign-in did not prove a one-time code. */
  adminNeedsCode?: AdminNeedsCode;
}

// A stored role that cannot be held over a unit gives nothing there, so it is not carried.
function heldOverUnits(person: SignedInPerson): UnitRoleHeld[] {
  return (person.unitRoles ?? []).flatMap(({ role, orgUnitId }) => {
    const permissions = unitPermissionsOf(role);
    return permissions.length > 0 ? [{ orgUnitId, role, permissions }] : [];
  });
}

type FindPerson = (db: Database, claims: TokenClaims) => Promise<SignedInPerson | undefined>;

// A web token names the person's sign-in groups, so the roles mapped to them follow it.
const syncingGroups: FindPerson = (db, claims) =>
  findPersonForSignIn(db, claims.subject, claims.groups);

// An assistant is never sent group names, so its token cannot say which mapped roles to keep.
const asStored: FindPerson = (db, claims) => findPersonBySubject(db, claims.subject);

async function findOrLink(
  db: Database,
  claims: TokenClaims,
  find: FindPerson,
  log: Log,
): Promise<SignedInPerson | undefined> {
  const known = await find(db, claims);
  if (known || !claims.email || !claims.emailVerified) {
    return known;
  }
  // Another request can link this sign-in first; the database then refuses ours, and theirs stands.
  const failure = await linkPersonToSubject(
    db,
    { subject: claims.subject, email: claims.email, name: claims.name },
    (accepted) => log({ level: 'info', msg: 'invite accepted', ...accepted }),
  ).then(
    () => undefined,
    (err: unknown) => err,
  );
  const linked = await find(db, claims);
  if (!linked && failure !== undefined) {
    throw failure;
  }
  return linked;
}

const NO_ACCOUNT = 'No account matches this sign-in. Ask an administrator to add you.';

// The caller hears little; the log line says which of the reasons it was, by subject, never email.
function turnedAway(claims: TokenClaims): ApiError {
  const why = (reason: string): ErrorOptions => ({
    cause: new Error(`no account for subject ${claims.subject}: ${reason}`),
  });
  if (!claims.email) {
    return new ApiError('not_registered', NO_ACCOUNT, undefined, why('the token has no email'));
  }
  if (!claims.emailVerified) {
    return new ApiError(
      'email_not_verified',
      'Your email address is not verified yet. Verify it, then sign in again.',
      undefined,
      why('the email in the token is not verified'),
    );
  }
  return new ApiError(
    'not_registered',
    NO_ACCOUNT,
    undefined,
    why('no single person who has not signed in yet has the email in the token'),
  );
}

async function principalFor(
  db: Database,
  claims: TokenClaims,
  find: FindPerson,
  log: Log = silentLog,
): Promise<Principal> {
  const person = await findOrLink(db, claims, find, log);
  if (!person) {
    throw turnedAway(claims);
  }
  if (person.status === 'deactivated') {
    throw new ApiError('deactivated', 'This account is deactivated');
  }
  if (person.status === 'invited') {
    await markSignedIn(db, person.id);
  }
  return principalOf(person, claims);
}

function principalOf(person: SignedInPerson, claims: TokenClaims): Principal {
  const { status: _status, unitRoles: _rows, ...rest } = person;
  // Keep any independently assigned roles, even on a password-only admin session.
  const roles =
    adminMfaRequired(process.env) && !claims.otpVerified
      ? person.roles.filter((role) => !needsCode(role))
      : person.roles;
  const unitRoles = heldOverUnits(person);
  return {
    ...rest,
    roles,
    permissions: permissionsOf(roles),
    ...(unitRoles.length > 0 ? { unitRoles } : {}),
    ...(roles.length < person.roles.length
      ? { adminNeedsCode: claims.throughSchool ? 'school' : 'local' }
      : {}),
  };
}

/** For a web token: the person's mapped roles are brought in line with the token's groups. */
export function loadPrincipal(
  db: Database,
  claims: TokenClaims,
  log: Log = silentLog,
): Promise<Principal> {
  return principalFor(db, claims, syncingGroups, log);
}

/** For an assistant token: the roles already stored, and never a sign-in group sync. */
export async function loadAssistantPrincipal(
  db: Database,
  claims: TokenClaims,
): Promise<Principal> {
  const client = claims.assistantClient;
  const denied = () => new ApiError('forbidden', 'This connection is not allowed');
  if (!client) {
    throw denied();
  }

  const allowed = async (store: Database, principal: Principal) => {
    const settings = await getMcpSettings(store, principal.organisationId);
    if (!settings.enabled || !settings[client]) {
      throw denied();
    }
    return principal;
  };
  // Read fresh settings even for an existing token. Active learners need no write transaction.
  const known = await asStored(db, claims);
  if (known?.status === 'active') {
    return allowed(db, principalOf(known, claims));
  }

  // Roll back any first-time account link or invitation activation if the policy refuses it.
  return db.transaction(async (tx) => allowed(tx, await principalFor(tx, claims, asStored)));
}
