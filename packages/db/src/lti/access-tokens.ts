import { sql } from 'drizzle-orm';
import { type Transaction } from '../audit.js';
import { type Database } from '../sign-in.js';
import { rowsIn } from './launches.js';
import { type LtiToolRow } from './tools.js';

/** An access token lives an hour, as is usual for client credentials. */
export const ACCESS_TOKEN_SECONDS = 3600;
// An assertion is kept a little past its expiry, so the clock leeway cannot reopen it.
const ASSERTION_KEEP_SECONDS = 120;

export interface TokenGrant {
  toolId: string;
  organisationId: string;
  /** What the assertion was verified with: a tool given another key since then gets no token. */
  key: Pick<LtiToolRow, 'jwksUrl' | 'publicJwk'>;
  /** From the verified client assertion: used once, and remembered until it expires. */
  jti: string;
  assertionExpiresAt: Date;
  tokenHash: string;
  scopes: readonly string[];
}

export type TokenGrantResult =
  { status: 'issued'; expiresAt: Date } | { status: 'replayed' } | { status: 'key_changed' };

// Held to the end: a change of the key waits, and then drops the token given here.
async function stillHasKey(tx: Transaction, { toolId, key }: TokenGrant): Promise<boolean> {
  const publicJwk = key.publicJwk && JSON.stringify(key.publicJwk);
  const held = await rowsIn(
    tx,
    sql`select 1 from lti_tools where id = ${toolId} and removed_at is null
          and jwks_url is not distinct from ${key.jwksUrl}::text
          and public_jwk is not distinct from ${publicJwk}::jsonb
        for share`,
  );
  return held.length > 0;
}

/**
 * Records the assertion's `jti` and issues the token in one transaction, so no token is ever
 * given for an assertion seen before. Expired assertions and tokens are pruned on the way.
 */
export function grantLtiAccessToken(db: Database, grant: TokenGrant): Promise<TokenGrantResult> {
  return db.transaction(async (tx) => {
    if (!(await stillHasKey(tx, grant))) {
      return { status: 'key_changed' };
    }
    await tx.execute(sql`delete from lti_assertions
      where expires_at < now() - make_interval(secs => ${ASSERTION_KEEP_SECONDS})`);
    await tx.execute(sql`delete from lti_access_tokens where expires_at < now()`);
    const recorded = await rowsIn<{ jti: string }>(
      tx,
      sql`insert into lti_assertions (tool_id, jti, expires_at)
          values (${grant.toolId}, ${grant.jti},
            greatest(${grant.assertionExpiresAt.toISOString()}::timestamptz, now()))
          on conflict (tool_id, jti) do nothing
          returning jti`,
    );
    if (recorded.length === 0) {
      return { status: 'replayed' };
    }
    const [token] = await rowsIn<{ expiresAt: string }>(
      tx,
      sql`insert into lti_access_tokens (organisation_id, tool_id, token_hash, scopes, expires_at)
          values (${grant.organisationId}, ${grant.toolId}, ${grant.tokenHash},
            ${sql.param([...grant.scopes])}::text[],
            now() + make_interval(secs => ${ACCESS_TOKEN_SECONDS}))
          returning expires_at::text as "expiresAt"`,
    );
    return { status: 'issued', expiresAt: new Date(token.expiresAt) };
  });
}

export interface ToolAccess {
  toolId: string;
  organisationId: string;
  scopes: string[];
}

/** The tool a live token belongs to. A removed tool's tokens find nothing. */
export async function findLtiAccess(
  db: Database,
  tokenHash: string,
): Promise<ToolAccess | undefined> {
  const [row] = await rowsIn<ToolAccess>(
    db,
    sql`select a.tool_id::text as "toolId", a.organisation_id::text as "organisationId",
          a.scopes as "scopes"
        from lti_access_tokens a
        join lti_tools t on t.id = a.tool_id and t.removed_at is null
        where a.token_hash = ${tokenHash} and a.expires_at > now()`,
  );
  return row;
}
