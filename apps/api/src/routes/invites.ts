import {
  InviteOpenParams,
  InviteOpenResponse,
  InvitePasswordBody,
  InvitePasswordResponse,
  INVITE_PASSWORD_ERRORS,
  InviteResendResponse,
  InvitesBody,
  InvitesResponse,
  MailStatusResponse,
  Person,
  PersonParams,
} from '@open-lms/contracts';
import { type Database } from '@open-lms/db';
import { type Api } from '../http/route.js';
import { type Log } from '../http/request-context.js';
import { type Making } from '../invites/account-state.js';
import { attemptCap } from '../invites/attempts.js';
import { sharedByKey } from '../invites/shared-work.js';
import { chooseFirstPassword, type PasswordGuard } from '../invites/password.js';
import {
  cancelInviteOf,
  inviteMany,
  openInvite,
  resendInvite,
  type Asker,
} from '../invites/service.js';
import { readySetup, type InviteSetup } from '../invites/setup.js';
import { type Principal } from '../auth/principal.js';
import { actorOf } from '../people/answer.js';
import { atMostAtOnce } from '../scorm/content/at-once.js';

const MANAGE_PEOPLE = 'people.manage';

interface Called {
  principal: Principal;
  requestId: string;
  log: Log;
}

function registerSending(api: Api, db: () => Database, setup: InviteSetup): void {
  const deps = ({ log }: Called) => ({ db: db(), setup: readySetup(setup), log });
  const asker = ({ principal, requestId }: Called): Asker => ({
    principal,
    actor: actorOf(principal, requestId),
  });

  // With `role`, the caller must also manage roles: asked with the people, in one transaction.
  api.route({
    method: 'post',
    path: '/invites',
    access: MANAGE_PEOPLE,
    body: InvitesBody,
    response: InvitesResponse,
    handler: (called) => inviteMany(deps(called), asker(called), called.body),
  });

  api.route({
    method: 'post',
    path: '/people/:id/invite/resend',
    access: MANAGE_PEOPLE,
    params: PersonParams,
    response: InviteResendResponse,
    handler: (called) => resendInvite(deps(called), asker(called), called.params.id),
  });

  api.route({
    method: 'post',
    path: '/people/:id/invite/cancel',
    access: MANAGE_PEOPLE,
    params: PersonParams,
    response: Person,
    handler: (called) => cancelInviteOf(deps(called), asker(called), called.params.id),
  });
}

// Whoever holds the link has not signed in yet, so there is nobody to ask for a permission.
function registerLinkRoutes(api: Api, db: () => Database, setup: InviteSetup): void {
  const { accounts } = setup;
  const guard: PasswordGuard = {
    tries: attemptCap(setup.passwordTries),
    oneAtATime: atMostAtOnce(1),
  };
  // An account the invite could not make is finished from the link: once at a time for an invite
  // however many open it, and no longer than making one account may take.
  const making: Making = { once: sharedByKey(), withinMs: setup.accountTimeoutMs };

  api.route({
    method: 'get',
    path: '/invites/open/:token',
    access: 'public',
    params: InviteOpenParams,
    response: InviteOpenResponse,
    cacheControl: 'no-store',
    handler: ({ params, log }) => openInvite({ db: db(), log, accounts, making }, params.token),
  });

  // The link is the proof here too. It sets a first password and never replaces one.
  api.route({
    method: 'post',
    path: '/invites/open/:token/password',
    access: 'public',
    params: InviteOpenParams,
    body: InvitePasswordBody,
    response: InvitePasswordResponse,
    cacheControl: 'no-store',
    errors: INVITE_PASSWORD_ERRORS,
    handler: ({ params, body, log }) =>
      chooseFirstPassword({ db: db(), log, accounts, guard }, params.token, body.password),
  });
}

/** Inviting people by email: send, send again, cancel, and the page behind a link. */
export function registerInviteRoutes(api: Api, db: () => Database, setup: InviteSetup): void {
  registerSending(api, db, setup);
  registerLinkRoutes(api, db, setup);

  /** Whether invites go out by mail, so the screen can say a link will be shown instead. */
  api.route({
    method: 'get',
    path: '/mail/status',
    access: MANAGE_PEOPLE,
    response: MailStatusResponse,
    handler: () => ({ configured: setup.mailer.configured }),
  });
}
