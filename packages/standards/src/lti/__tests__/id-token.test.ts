import { decodeProtectedHeader, generateKeyPair, jwtVerify } from 'jose';
import { describe, expect, it } from 'vitest';
import { resourceLinkClaims, signIdToken, type ResourceLinkLaunch } from '../id-token.js';
import { AGS_SCOPES, CLAIMS, LEARNER_ROLE } from '../vocabulary.js';

const NOW = new Date('2026-12-22T10:00:00Z');
const NOW_SECONDS = NOW.getTime() / 1000;

const launch: ResourceLinkLaunch = {
  issuer: 'https://lms.example.test',
  clientId: 'client-1',
  deploymentId: 'deployment-1',
  subject: '3f6c4bb2-35d4-4a56-9b1f-2f2a3fd3a8f0',
  nonce: 'nonce-1',
  jti: 'jti-1',
  targetLinkUri: 'https://tool.example.test/launch',
  resourceLink: { id: 'course-1', title: 'Pricing calls' },
  context: { id: 'course-1', title: 'Pricing calls' },
  roles: [],
  documentTarget: 'iframe',
};

describe('resourceLinkClaims', () => {
  it('has every claim a resource link launch requires, and nothing about the person', () => {
    const claims = resourceLinkClaims(launch, NOW);
    expect(claims).toEqual({
      iss: 'https://lms.example.test',
      aud: 'client-1',
      azp: 'client-1',
      sub: launch.subject,
      nonce: 'nonce-1',
      jti: 'jti-1',
      iat: NOW_SECONDS,
      exp: NOW_SECONDS + 300,
      [CLAIMS.messageType]: 'LtiResourceLinkRequest',
      [CLAIMS.version]: '1.3.0',
      [CLAIMS.deploymentId]: 'deployment-1',
      [CLAIMS.targetLinkUri]: 'https://tool.example.test/launch',
      [CLAIMS.resourceLink]: { id: 'course-1', title: 'Pricing calls' },
      [CLAIMS.roles]: [],
      [CLAIMS.context]: {
        id: 'course-1',
        title: 'Pricing calls',
        type: ['http://purl.imsglobal.org/vocab/lis/v2/course#CourseOffering'],
      },
      [CLAIMS.launchPresentation]: { document_target: 'iframe' },
    });
  });

  it('adds the person only as given, and leaves out what is empty', () => {
    const claims = resourceLinkClaims(
      {
        ...launch,
        roles: [LEARNER_ROLE],
        person: { name: 'Ada Lane', email: 'ada@example.test', givenName: '' },
        custom: { level: 'two' },
        returnUrl: 'https://lms.example.test/courses/1',
      },
      NOW,
    );
    expect(claims).toMatchObject({
      name: 'Ada Lane',
      email: 'ada@example.test',
      [CLAIMS.roles]: [LEARNER_ROLE],
      [CLAIMS.custom]: { level: 'two' },
      [CLAIMS.launchPresentation]: {
        document_target: 'iframe',
        return_url: 'https://lms.example.test/courses/1',
      },
    });
    expect(claims).not.toHaveProperty('given_name');
    expect(claims).not.toHaveProperty('family_name');
    expect(resourceLinkClaims({ ...launch, custom: {} }, NOW)).not.toHaveProperty(CLAIMS.custom);
  });

  it('names the grade service endpoints when the course has a line item', () => {
    const grades = {
      scope: [AGS_SCOPES.lineItemReadOnly, AGS_SCOPES.score],
      lineItems: 'https://lms.example.test/lti/ags/courses/1/line-items',
      lineItem: 'https://lms.example.test/lti/ags/line-items/2',
    };
    expect(resourceLinkClaims({ ...launch, grades }, NOW)[CLAIMS.ags]).toEqual({
      scope: grades.scope,
      lineitems: grades.lineItems,
      lineitem: grades.lineItem,
    });
  });

  it('lives five minutes by default and never more than ten', () => {
    expect(resourceLinkClaims(launch, NOW, 60).exp).toBe(NOW_SECONDS + 60);
    expect(() => resourceLinkClaims(launch, NOW, 601)).toThrow(/lifetime/);
    expect(() => resourceLinkClaims(launch, NOW, 0)).toThrow(/lifetime/);
  });

  it('refuses a launch without the values a tool needs to accept it', () => {
    for (const missing of ['issuer', 'clientId', 'deploymentId', 'subject', 'nonce', 'jti']) {
      expect(() => resourceLinkClaims({ ...launch, [missing]: '' }, NOW)).toThrow(missing);
    }
    expect(() => resourceLinkClaims({ ...launch, resourceLink: { id: '' } }, NOW)).toThrow();
    expect(() => resourceLinkClaims({ ...launch, targetLinkUri: '' }, NOW)).toThrow('target');
    expect(() => resourceLinkClaims({ ...launch, context: { id: '' } }, NOW)).toThrow('context');
    expect(() => resourceLinkClaims({ ...launch, subject: 's'.repeat(256) }, NOW)).toThrow('255');
    expect(() => resourceLinkClaims({ ...launch, deploymentId: 'd'.repeat(256) }, NOW)).toThrow(
      '255',
    );
  });
});

describe('signIdToken', () => {
  it('signs with RS256 and the key id, and a verifier with the public key accepts it', async () => {
    const { privateKey, publicKey } = await generateKeyPair('RS256');
    const token = await signIdToken(resourceLinkClaims(launch, NOW), privateKey, 'kid-1');
    expect(decodeProtectedHeader(token)).toEqual({ alg: 'RS256', kid: 'kid-1', typ: 'JWT' });
    const { payload } = await jwtVerify(token, publicKey, {
      issuer: launch.issuer,
      audience: 'client-1',
      currentDate: NOW,
    });
    expect(payload.nonce).toBe('nonce-1');
  });

  it('refuses a key that is not a private RSA key', async () => {
    const { publicKey } = await generateKeyPair('RS256');
    const { privateKey: ecKey } = await generateKeyPair('ES256');
    const claims = resourceLinkClaims(launch, NOW);
    await expect(signIdToken(claims, publicKey, 'k')).rejects.toThrow();
    await expect(signIdToken(claims, ecKey, 'k')).rejects.toThrow();
    await expect(
      signIdToken(claims, (await generateKeyPair('RS256')).privateKey, ''),
    ).rejects.toThrow('kid');
    // Making an RSA key is a search for primes, which can take seconds on a busy machine.
  }, 30_000);
});
