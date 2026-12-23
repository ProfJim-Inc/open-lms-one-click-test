import 'server-only';
import {
  InviteResendResponse,
  InvitesResponse,
  MailStatusResponse,
  Person,
  type InvitesBody,
} from '@open-lms/contracts';
import {
  callAdminApi,
  reasonOf,
  type ApiFailure,
  type ApiResult,
  type ApiSession,
} from './admin-call';
import { callApi } from './call';

const INVITES = '/invites';
const TOO_SOON = 429;
// The API mails before it answers, and bounds a whole batch at about twenty seconds.
const MAIL_TIMEOUT_MS = 30_000;
const inviteOf = (id: string, act: 'resend' | 'cancel'): string =>
  `/people/${encodeURIComponent(id)}/invite/${act}`;

/** A resend can also be asked for too soon after the last one, which is not an error. */
export type ResendResult =
  { ok: true; data: InviteResendResponse } | ({ ok: false } & (ApiFailure | { kind: 'too_soon' }));

/** Invites every address. Each one gets its own outcome, so one bad line refuses nothing else. */
export const sendInvites = (
  body: InvitesBody,
  session?: ApiSession,
): Promise<ApiResult<InvitesResponse>> =>
  callAdminApi(
    { method: 'POST', path: INVITES, body, shape: InvitesResponse, timeoutMs: MAIL_TIMEOUT_MS },
    session,
  );

/** Makes a new link for an invited person; the one before it stops working. */
export async function resendInvite(id: string, session?: ApiSession): Promise<ResendResult> {
  const method = 'POST';
  const answer = await callApi(
    {
      method,
      path: inviteOf(id, 'resend'),
      shape: InviteResendResponse,
      timeoutMs: MAIL_TIMEOUT_MS,
    },
    session,
  );
  if (answer.ok) {
    return answer;
  }
  const { code, status } = answer.failure;
  return code === 'too_many_requests' && status === TOO_SOON
    ? { ok: false, kind: 'too_soon' }
    : { ok: false, ...reasonOf(answer.failure, method) };
}

/** Ends the link and deactivates the person, who never signed in. */
export const cancelInvite = (id: string, session?: ApiSession): Promise<ApiResult<Person>> =>
  callAdminApi({ method: 'POST', path: inviteOf(id, 'cancel'), shape: Person }, session);

/** Whether this install can send mail. Without it an invite is a link to pass on by hand. */
export const fetchMailStatus = (session?: ApiSession): Promise<ApiResult<MailStatusResponse>> =>
  callAdminApi({ path: '/mail/status', shape: MailStatusResponse }, session);
