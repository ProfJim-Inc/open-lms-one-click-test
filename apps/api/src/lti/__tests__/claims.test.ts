import { describe, expect, it } from 'vitest';
import { type AuthenticatedLaunch } from '@open-lms/db';
import { lti } from '@open-lms/standards';
import { launchFor, personFor, rolesFor } from '../claims.js';

const launch = (allowedFields: AuthenticatedLaunch['allowedFields']): AuthenticatedLaunch => ({
  launchId: crypto.randomUUID(),
  organisationId: crypto.randomUUID(),
  clientId: crypto.randomUUID(),
  deploymentId: crypto.randomUUID(),
  subject: crypto.randomUUID(),
  targetLinkUri: 'https://tool.example.test/launch',
  custom: { level: 'two' },
  allowedFields,
  courseId: crypto.randomUUID(),
  courseTitle: 'Coached practice',
  lineItemId: crypto.randomUUID(),
  displayName: 'Ada Lane',
  email: 'ada@example.test',
  givenName: 'Ada',
  familyName: 'Lane',
});

describe('what a tool learns about the person', () => {
  it('is nothing but the subject by default', () => {
    expect(personFor(launch([]), 'connected')).toEqual({});
    expect(rolesFor(launch([]), 'connected')).toEqual([]);
  });

  it('is each field the admin allowed, on a connected install', () => {
    expect(personFor(launch(['name']), 'connected')).toEqual({
      name: 'Ada Lane',
      givenName: 'Ada',
      familyName: 'Lane',
    });
    expect(personFor(launch(['email']), 'connected')).toEqual({ email: 'ada@example.test' });
    expect(rolesFor(launch(['roles']), 'connected')).toEqual([lti.LEARNER_ROLE]);
  });

  it('is nothing on an internal-only install, whatever the tool may have', () => {
    const all = launch(['name', 'email', 'roles']);
    expect(personFor(all, 'internal-only')).toEqual({});
    expect(rolesFor(all, 'internal-only')).toEqual([]);
  });

  it('builds a name from the given and family names when there is no display name', () => {
    const person = personFor({ ...launch(['name']), displayName: null }, 'connected');
    expect(person.name).toBe('Ada Lane');
  });
});

describe('the launch the id_token states', () => {
  it('uses the course as context and resource link, with the tool’s custom values', () => {
    const given = launch([]);
    const addresses = {
      issuer: 'https://lms.example.test',
      lineItems: 'https://lms.example.test/lti/line-items',
      lineItem: 'https://lms.example.test/lti/line-items/1',
    };
    const stated = launchFor(given, 'nonce-1', addresses, 'connected');
    expect(stated).toMatchObject({
      subject: given.subject,
      nonce: 'nonce-1',
      resourceLink: { id: given.courseId, title: 'Coached practice' },
      context: { id: given.courseId },
      custom: { level: 'two' },
      grades: { scope: lti.SUPPORTED_SCOPES, lineItem: addresses.lineItem },
    });
    expect(stated.jti).not.toBe(launchFor(given, 'nonce-1', addresses, 'connected').jti);
  });
});
