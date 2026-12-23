import { type Request, type Response, type Router } from 'express';
import {
  ACCESS_TOKEN_SECONDS,
  findLtiToolByClientId,
  grantLtiAccessToken,
  type LtiToolRow,
} from '@open-lms/db';
import { lti } from '@open-lms/standards';
import { type LtiContext } from './context.js';
import { reasonOf } from '../errors.js';
import { answerOAuthError, hashOf, newSecret, readForm, UUID } from './http.js';

const NOT_GRANTED = {
  replayed: { level: 'error', msg: 'lti client assertion used twice' },
  key_changed: { level: 'info', msg: 'lti tool key changed during a token request' },
} as const;

const NOT_THIS_CLIENT = 'The client could not be authenticated';

function refuseClient(res: Response): void {
  answerOAuthError(res, 401, 'invalid_client', NOT_THIS_CLIENT);
}

// Read before the signature is checked, only to know whose keys to check it with.
async function claimedTool(ctx: LtiContext, assertion: string): Promise<LtiToolRow | undefined> {
  const clientId = lti.claimedClientId(assertion);
  return clientId && UUID.test(clientId)
    ? await findLtiToolByClientId(ctx.db(), clientId)
    : undefined;
}

type Verified = { tool: LtiToolRow; jti: string; expiresAt: Date };

// Undefined when the tool's key set could not be fetched: its fault or the network's, not the
// assertion's.
function checked(ctx: LtiContext, tool: LtiToolRow, assertion: string) {
  return lti
    .verifyClientAssertion(assertion, {
      clientId: tool.clientId,
      tokenUrl: `${ctx.settings.publicUrl}/lti/token`,
      keys: ctx.toolKeys(tool),
      now: new Date(),
    })
    .catch((err: unknown) => {
      ctx.log({
        level: 'error',
        msg: 'lti tool keys unavailable',
        toolId: tool.id,
        error: reasonOf(err),
      });
      return undefined;
    });
}

/** The tool the assertion is from, once its signature and claims are checked; or answered. */
async function verifiedTool(
  ctx: LtiContext,
  assertion: string,
  res: Response,
): Promise<Verified | undefined> {
  const tool = await claimedTool(ctx, assertion);
  if (!tool) {
    refuseClient(res);
    return undefined;
  }
  const verified = await checked(ctx, tool, assertion);
  if (!verified) {
    answerOAuthError(res, 503, 'temporarily_unavailable', 'The client keys could not be read');
    return undefined;
  }
  if (!verified.ok) {
    ctx.log({
      level: 'info',
      msg: 'lti client assertion refused',
      toolId: tool.id,
      reason: verified.reason,
    });
    refuseClient(res);
    return undefined;
  }
  return { tool, jti: verified.jti, expiresAt: verified.expiresAt };
}

function answerToken(res: Response, token: string, scopes: readonly string[]): void {
  res
    .set('Cache-Control', 'no-store')
    .set('Pragma', 'no-cache')
    .json({
      access_token: token,
      token_type: 'Bearer',
      expires_in: ACCESS_TOKEN_SECONDS,
      scope: scopes.join(' '),
    });
}

/** The client credentials grant (LTI Security Framework 4.1), for the grade services. */
async function issue(ctx: LtiContext, req: Request, res: Response): Promise<void> {
  const read = lti.readTokenRequest((req.body as Record<string, unknown> | undefined) ?? {});
  if (!read.ok) {
    answerOAuthError(res, lti.TOKEN_ERROR_STATUS[read.error], read.error, read.description);
    return;
  }
  const verified = await verifiedTool(ctx, read.assertion, res);
  if (!verified) {
    return;
  }
  const { tool } = verified;
  // Counted only once the tool has proved itself, so nobody else can spend a tool's allowance.
  if (!ctx.tokenLimit(tool.id)) {
    res.set('Retry-After', '60');
    answerOAuthError(res, 429, 'invalid_request', 'Too many token requests; try again later');
    return;
  }
  const token = newSecret();
  const granted = await grantLtiAccessToken(ctx.db(), {
    toolId: tool.id,
    organisationId: tool.organisationId,
    key: tool,
    jti: verified.jti,
    assertionExpiresAt: verified.expiresAt,
    tokenHash: hashOf(token),
    scopes: read.scopes,
  });
  if (granted.status !== 'issued') {
    ctx.log({ ...NOT_GRANTED[granted.status], toolId: tool.id });
    refuseClient(res);
    return;
  }
  answerToken(res, token, read.scopes);
}

export function registerTokenEndpoint(router: Router, ctx: () => LtiContext): void {
  router.post('/token', readForm, (req, res) => issue(ctx(), req, res));
}
