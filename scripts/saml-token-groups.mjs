// The broker test supplies a real access token on stdin. Only return the API's mapping keys.
import { readFileSync } from 'node:fs';
import { argv, stdout } from 'node:process';
import { URL } from 'node:url';
import { createTokenVerifier } from '../apps/api/src/auth/token.ts';

const issuer = argv[2];
const verify = createTokenVerifier({
  issuer,
  jwksUrl: new URL(issuer + '/protocol/openid-connect/certs'),
  audience: 'lms-web',
});
const claims = await verify(readFileSync(0, 'utf8'));
stdout.write(JSON.stringify(claims.groups ?? []));
