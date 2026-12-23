import { createLogger } from '@open-lms/logger';
import { captureLogs } from '@open-lms/logger/testing';
import { type Express } from 'express';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ErrorBody, MeResponse, PERMISSIONS } from '@open-lms/contracts';
import { schema } from '@open-lms/db';
import { openTestDb, seedOrganisation, seedPerson, type OpenTestDb } from '@open-lms/db/testing';
import {
  AUDIENCE,
  ISSUER,
  startIdentityProvider,
  type FakeIdentityProvider,
} from './identity-provider.js';
import { testLaunchKey } from './launch-key.js';
import { PERSON } from './test-app.js';
import { createApp, type AppOptions } from '../app.js';
import { createAuthenticate } from '../auth/authenticate.js';
import { loadPrincipal } from '../auth/principal.js';
import { createTokenVerifier } from '../auth/token.js';
import { ensureFirstAdmin } from '../first-admin.js';
import { testAccess } from '../mcp/__tests__/access-fixture.js';
import { type RouteInfo } from '../http/route.js';

const up = () => Promise.resolve(true);
const down = () => Promise.resolve(false);
const broken = () => Promise.reject(new Error('connection refused'));
const quiet = () => undefined;
const app = (readiness?: AppOptions['readiness']) => createApp({ readiness });

describe('GET /health', () => {
  it('answers ok', async () => {
    const res = await request(app()).get('/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
  });
});

describe('GET /ready', () => {
  it('is 200 when the database and storage answer', async () => {
    const res = await request(app({ database: up, storage: up })).get('/ready');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ready: true, checks: { database: true, storage: true } });
  });

  it('is 503 and names the failing check when storage is down', async () => {
    const res = await request(app({ database: up, storage: down })).get('/ready');
    expect(res.status).toBe(503);
    expect(res.body.checks).toEqual({ database: true, storage: false });
  });

  it('treats a throwing check as not ready', async () => {
    const res = await request(app({ database: broken, storage: up })).get('/ready');
    expect(res.status).toBe(503);
    expect(res.body.checks.database).toBe(false);
  });

  it('shows launch signing as off when its key is set but bad, and stays ready', async () => {
    const broken = createApp({
      readiness: { database: up, storage: up },
      launchSigningBroken: true,
    });

    const res = await request(broken).get('/ready');

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      ready: true,
      checks: { database: true, storage: true, launchSigning: false },
    });
  });

  it('still names a failing check beside a bad launch key', async () => {
    const broken = createApp({
      readiness: { database: up, storage: down },
      launchSigningBroken: true,
    });

    const res = await request(broken).get('/ready');

    expect(res.status).toBe(503);
    expect(res.body.checks).toEqual({ database: true, storage: false, launchSigning: false });
  });

  it('shows MCP as off when it is switched on but its settings are bad, and stays ready', async () => {
    const broken = createApp({ readiness: { database: up, storage: up }, mcpBroken: true });

    const res = await request(broken).get('/ready');

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      ready: true,
      checks: { database: true, storage: true, mcp: false },
    });
    expect((await request(broken).post('/mcp')).status).toBe(404);
  });

  it('is 503 when no checks are wired', async () => {
    const res = await request(app()).get('/ready');
    expect(res.status).toBe(503);
    expect(res.body).toEqual({ ready: false, checks: {} });
  });
});

interface Layer {
  name: string;
  route?: { path: string; methods: Record<string, boolean> };
}

const layersOf = (server: Express): Layer[] =>
  (server.router as unknown as { stack: Layer[] }).stack;

function expressRoutes(server: Express): string[] {
  return layersOf(server).flatMap((layer) =>
    layer.route ? Object.keys(layer.route.methods).map((m) => `${m} ${layer.route?.path}`) : [],
  );
}

describe('the routes', () => {
  const server = app();
  const declared = server.locals.routes as RouteInfo[];

  it('are all declared through the route helper, so each one states who may call it', () => {
    expect(expressRoutes(server)).toEqual(declared.map((r) => `${r.method} ${r.path}`));
    expect(declared.length).toBeGreaterThan(0);
  });

  // A router or static folder mounted with `app.use` would serve paths with no access rule.
  it('are the only thing mounted besides the known middleware', () => {
    const logging = createApp({ logger: createLogger({ service: 'api', level: 'silent' }) });
    const others = layersOf(logging).filter((layer) => !layer.route);
    expect(others.map((layer) => layer.name)).toEqual([
      'assignRequestId',
      'writeRequestLine',
      'helmetMiddleware',
      'router', // SCIM has its own bearer check and protocol error shape.
      'router', // LTI has its own messages, tokens and media types; see lti/endpoint.ts.
      'notFound',
      'answerError',
    ]);
    expect(expressRoutes(logging)).toEqual(expressRoutes(server));
  });

  // Adding a route nobody has to sign in for means adding it here on purpose.
  // An invite link is opened by someone who cannot sign in yet: the token in it is the proof,
  // for the page behind it and for the first password of the account the invite made. A video
  // address carries its own proof too.
  it('are public only for the two status checks, invite links and video addresses', () => {
    const open = declared.filter((r) => r.access === 'public').map((r) => r.path);
    expect(open).toEqual([
      '/health',
      '/ready',
      '/invites/open/:token',
      '/invites/open/:token/password',
      '/media/videos/:token',
    ]);
  });

  // Coaches and roleplays outside the LMS fetch the launch key set without a token.
  it('add only the public launch key set when a launch key is set', async () => {
    const withKey = createApp({ launchKey: (await testLaunchKey()).key });
    const routes = withKey.locals.routes as RouteInfo[];
    const open = routes.filter((r) => r.access === 'public').map((r) => r.path);
    expect(open).toEqual([
      '/health',
      '/ready',
      '/.well-known/jwks.json',
      '/invites/open/:token',
      '/invites/open/:token/password',
      '/media/videos/:token',
    ]);
    expect(expressRoutes(withKey)).toEqual(routes.map((r) => `${r.method} ${r.path}`));
  });

  // Adding a tool lets an AI assistant call the route for the signed-in person, so it is on purpose.
  it('offer only the five learner reads as MCP tools', () => {
    const tools = declared.flatMap((r) =>
      [r.mcp ?? []].flat().map((tool) => `${tool.name} ${r.method} ${r.path}`),
    );
    expect(tools).toEqual([
      'get_current_user get /me',
      'get_my_learning_profile get /me/profile',
      'list_my_courses get /me/courses',
      'get_course get /me/courses/:courseId',
      'get_my_progress get /me/progress',
    ]);
  });

  // /mcp speaks a protocol, so it is mounted beside the routes, not through the helper. It signs
  // in like a route and runs each tool's own route steps, so nothing behind it is public.
  it('advertise public metadata and require sign-in on all MCP methods when enabled', async () => {
    const noToken = createAuthenticate(
      () => Promise.reject(new Error('no token is sent')),
      () => Promise.reject(new Error('no token is sent')),
    );
    const withMcp = createApp({ authenticate: noToken, mcp: testAccess(noToken) });
    const added = expressRoutes(withMcp).filter((r) => !expressRoutes(server).includes(r));
    expect(added).toEqual([
      'get /.well-known/oauth-protected-resource/mcp',
      'post /mcp',
      'get /mcp',
      'delete /mcp',
    ]);
    const middleware = (app: Express) =>
      layersOf(app).flatMap((layer) => (layer.route ? [] : [layer.name]));
    expect(middleware(withMcp)).toEqual(middleware(server));
    for (const method of ['post', 'get', 'delete'] as const) {
      const res = await request(withMcp)[method]('/mcp');
      expect(res.status).toBe(401);
      expect(res.headers['www-authenticate']).toContain('resource_metadata=');
    }
  });

  // Changing who may call a route means changing it here on purpose.
  it('each state the permission they need', () => {
    const access = Object.fromEntries(declared.map((r) => [`${r.method} ${r.path}`, r.access]));
    expect(access).toEqual({
      'get /health': 'public',
      'get /ready': 'public',
      'get /me': 'signed-in',
      'get /me/profile': 'signed-in',
      'get /me/name': 'signed-in',
      'put /me/name': 'signed-in',
      'get /me/mcp-connection': 'signed-in',
      'get /openapi.json': 'signed-in',
      'get /admin/learners/:userId/profile': 'progress.read',
      'get /admin/items/:itemId/context-policy': 'context.manage',
      'put /admin/items/:itemId/context-policy': 'context.manage',
      'get /me/ai-coach': 'signed-in',
      'get /me/ai-coach/picture': 'signed-in',
      'put /admin/ai-coach': 'org.manage',
      'put /admin/ai-coach/picture': 'org.manage',
      'delete /admin/ai-coach/picture': 'org.manage',
      'get /me/brand': 'signed-in',
      'get /me/brand/background': 'signed-in',
      'get /me/brand/logo': 'signed-in',
      'put /admin/brand/look': 'org.manage',
      'put /admin/brand/logo': 'org.manage',
      'delete /admin/brand/logo': 'org.manage',
      'put /admin/brand/background': 'org.manage',
      'delete /admin/brand/background': 'org.manage',
      'get /me/consents': 'signed-in',
      'put /me/consents/:source': 'signed-in',
      'get /admin/overview': {
        anyOf: [
          { permission: 'people.read', over: 'unit' },
          { permission: 'progress.read', over: 'unit' },
          'courses.manage',
        ],
      },
      'get /audit-events': 'audit.read',
      'get /audit-events/export': 'audit.read',
      'get /people': { permission: 'people.read', over: 'unit' },
      'get /people/:id': { permission: 'people.read', over: 'unit' },
      'post /people': 'people.manage',
      'post /people/import': 'people.manage',
      'post /people/import/check': 'people.manage',
      'patch /people/:id': 'people.manage',
      'post /people/:id/deactivate': 'people.manage',
      'post /people/:id/reactivate': 'people.manage',
      'put /people/:id/roles/:role': 'roles.manage',
      'delete /people/:id/roles/:role': 'roles.manage',
      'post /invites': 'people.manage',
      'post /people/:id/invite/resend': 'people.manage',
      'post /people/:id/invite/cancel': 'people.manage',
      'get /invites/open/:token': 'public',
      'post /invites/open/:token/password': 'public',
      'get /mail/status': 'people.manage',
      'get /people/:id/unit-roles': 'roles.manage',
      'get /groups': 'people.read',
      'get /groups/:id': 'people.read',
      'post /groups': 'people.manage',
      'patch /groups/:id': 'people.manage',
      'delete /groups/:id': 'people.manage',
      'get /groups/:id/members': 'people.read',
      'post /groups/:id/members/add': 'people.manage',
      'post /groups/:id/members/remove': 'people.manage',
      'get /people/:id/groups': 'people.read',
      'get /admin/setup': 'platform.manage',
      'put /admin/setup': 'platform.manage',
      'get /admin/mcp': 'platform.manage',
      'get /admin/ai-provider': 'platform.manage',
      'put /admin/ai-provider/:provider': 'platform.manage',
      'delete /admin/ai-provider/:provider': 'platform.manage',
      'post /admin/ai-provider/:provider/use': 'platform.manage',
      'post /admin/ai-provider/:provider/check': 'platform.manage',
      'patch /admin/mcp': 'platform.manage',
      'get /admin/scim/tokens': 'platform.manage',
      'post /admin/scim/tokens': 'platform.manage',
      'delete /admin/scim/tokens/:id': 'platform.manage',
      'get /admin/group-role-mappings': 'roles.manage',
      'post /admin/group-role-mappings': 'roles.manage',
      'get /admin/group-role-mappings/:id': 'roles.manage',
      'patch /admin/group-role-mappings/:id': 'roles.manage',
      'delete /admin/group-role-mappings/:id': 'roles.manage',
      'get /org-units': { permission: 'people.read', over: 'unit' },
      'get /org-units/:id': { permission: 'people.read', over: 'unit' },
      'post /org-units': 'org.manage',
      'patch /org-units/:id': 'org.manage',
      'delete /org-units/:id': 'org.manage',
      'get /org-units/:id/members': { permission: 'people.read', over: 'unit' },
      'put /org-units/:id/members/:userId': 'people.manage',
      'delete /org-units/:id/members/:userId': 'people.manage',
      'get /org-units/:id/roles': 'roles.manage',
      'put /org-units/:id/roles/:role/people/:userId': 'roles.manage',
      'delete /org-units/:id/roles/:role/people/:userId': 'roles.manage',
      'post /courses': 'courses.manage',
      'get /courses': 'courses.manage',
      'get /course-categories': 'courses.manage',
      'get /courses/:courseId': 'courses.manage',
      'patch /courses/:courseId': 'courses.manage',
      'post /courses/:courseId/publish': 'courses.manage',
      'post /courses/:courseId/unpublish': 'courses.manage',
      'delete /courses/:courseId': 'courses.manage',
      'post /courses/:courseId/video-uploads': 'courses.manage',
      'get /courses/:courseId/video-uploads': 'courses.manage',
      'get /video-uploads/:uploadId': 'courses.manage',
      'put /video-uploads/:uploadId/parts/:partNumber': 'courses.manage',
      'post /video-uploads/:uploadId/complete': 'courses.manage',
      'delete /video-uploads/:uploadId': 'courses.manage',
      'get /courses/:courseId/modules': 'courses.manage',
      'put /courses/:courseId/modules': 'courses.manage',
      'put /courses/:courseId/scorm-package': 'courses.manage',
      'put /courses/:courseId/cmi5-package': 'courses.manage',
      'post /courses/:courseId/modules/:moduleId/scorm-package': 'courses.manage',
      'put /courses/:courseId/items/:itemId/scorm-package': 'courses.manage',
      'post /courses/:courseId/modules/:moduleId/cmi5-package': 'courses.manage',
      'put /courses/:courseId/items/:itemId/cmi5-package': 'courses.manage',
      'put /courses/:courseId/enrolments/:userId': 'enrolments.manage',
      'delete /courses/:courseId/enrolments/:userId': 'enrolments.manage',
      'get /me/courses': 'signed-in',
      'get /me/progress': 'signed-in',
      'get /me/progress/summary': 'signed-in',
      'get /me/courses/:courseId': 'signed-in',
      'get /me/courses/:courseId/outline': 'signed-in',
      'post /me/courses/:courseId/launch': 'signed-in',
      'post /me/courses/:courseId/items/:itemId/launch': 'signed-in',
      'post /me/attempts/:attemptId/progress': 'signed-in',
      'post /me/attempts/:attemptId/complete': 'signed-in',
      'post /me/attempts/:attemptId/playback': 'signed-in',
      'get /media/videos/:token': 'public',
      'get /progress/courses': { permission: 'progress.read', over: 'unit' },
      'get /progress/courses/:courseId/learners': { permission: 'progress.read', over: 'unit' },
      'get /progress/people/:id/courses': { permission: 'progress.read', over: 'unit' },
      'get /progress/summary': { permission: 'progress.read', over: 'unit' },
      'get /progress/units': { permission: 'progress.read', over: 'unit' },
      'post /admin/lti/tools': 'platform.manage',
      'get /admin/lti/tools': 'platform.manage',
      'get /lti-tools': 'courses.manage',
      'get /admin/lti/tools/:toolId': 'platform.manage',
      'patch /admin/lti/tools/:toolId': 'platform.manage',
      'delete /admin/lti/tools/:toolId': 'platform.manage',
      'post /admin/lti/tools/:toolId/test': 'platform.manage',
      'get /admin/lti/keys': 'platform.manage',
      'post /admin/lti/keys/rotate': 'platform.manage',
      'get /courses/:courseId/enrolment-rules': 'enrolments.manage',
      'post /courses/:courseId/enrolment-rules/dry-run': 'enrolments.manage',
      'post /courses/:courseId/enrolment-rules': 'enrolments.manage',
      'delete /courses/:courseId/enrolment-rules/:ruleId': 'enrolments.manage',
      'post /learning-paths': 'courses.manage',
      'get /learning-paths': 'courses.manage',
      'get /learning-paths/:pathId': 'courses.manage',
      'patch /learning-paths/:pathId': 'courses.manage',
      'delete /learning-paths/:pathId': 'courses.manage',
      'put /learning-paths/:pathId/courses': 'courses.manage',
      'get /learning-paths/:pathId/assignments': 'enrolments.manage',
      'post /learning-paths/:pathId/assignments': 'enrolments.manage',
      'patch /learning-paths/:pathId/assignments/:assignmentId': 'enrolments.manage',
      'delete /learning-paths/:pathId/assignments/:assignmentId': 'enrolments.manage',
      'get /me/learning-paths': 'signed-in',
      'get /me/learning-paths/:pathId': 'signed-in',
      'get /progress/learning-paths': { permission: 'progress.read', over: 'unit' },
      'get /progress/learning-paths/:pathId': { permission: 'progress.read', over: 'unit' },
      'get /progress/learning-paths/:pathId/learners': {
        permission: 'progress.read',
        over: 'unit',
      },
      'get /library-items': 'courses.manage',
      'post /library-items': 'courses.manage',
      'patch /library-items/:libraryItemId': 'courses.manage',
      'post /library-items/:libraryItemId/archive': 'courses.manage',
      'post /library-items/:libraryItemId/restore': 'courses.manage',
    });
  });

  it('answer 500 in the error shape, with the reason logged, when no database was given', async () => {
    const logs = captureLogs();
    const reader = { ...PERSON, permissions: [...PERMISSIONS] };
    const noDatabase = createApp({
      authenticate: () => Promise.resolve(reader),
      logger: createLogger({ service: 'api', destination: logs.stream }),
    });

    const res = await request(noDatabase).get('/people');

    expect(res.status).toBe(500);
    expect(ErrorBody.parse(res.body).error.code).toBe('internal');
    expect(logs.lines()).toContainEqual(
      expect.objectContaining({ error: expect.stringContaining('database') }),
    );
  });

  it('answer in the error shape when sign-in is not wired, and stay up', async () => {
    const res = await request(server).get('/me').set('authorization', 'Bearer abc');
    expect(res.status).toBe(503);
    expect(ErrorBody.parse(res.body).error.code).toBe('auth_unavailable');
    expect((await request(server).get('/health')).status).toBe(200);
  });
});

describe('GET /me', () => {
  let idp: FakeIdentityProvider;
  let t: OpenTestDb;
  let server: Express;
  let org: string;

  beforeAll(async () => {
    idp = await startIdentityProvider();
    t = await openTestDb();
    org = await seedOrganisation(t.db);
    const verify = createTokenVerifier({
      issuer: ISSUER,
      jwksUrl: idp.jwksUrl,
      audience: AUDIENCE,
    });
    const authenticate = createAuthenticate(verify, (claims) => loadPrincipal(t.db, claims));
    server = createApp({ authenticate });
  });

  afterAll(async () => {
    await idp.close();
    await t.close();
  });

  const me = async (claims: Record<string, unknown>) =>
    request(server)
      .get('/me')
      .set('authorization', `Bearer ${await idp.token(claims)}`);

  it('asks to sign in when there is no token', async () => {
    const res = await request(server).get('/me');
    expect(res.status).toBe(401);
    expect(ErrorBody.parse(res.body).error.code).toBe('unauthenticated');
  });

  it('refuses a token from somewhere else', async () => {
    const res = await me({ iss: 'https://elsewhere.example.test' });
    expect(res.status).toBe(401);
  });

  it('turns away a signed-in person nobody added', async () => {
    const res = await me({ sub: 'stranger', email: 'stranger@example.test' });
    expect(res.status).toBe(403);
    expect(ErrorBody.parse(res.body).error.code).toBe('not_registered');
  });

  it('turns away a deactivated person', async () => {
    await seedPerson(t.db, org, {
      externalId: 'gone',
      status: 'deactivated',
      deactivatedAt: new Date(),
    });
    const res = await me({ sub: 'gone' });
    expect(res.status).toBe(403);
    expect(ErrorBody.parse(res.body).error.code).toBe('deactivated');
  });

  it('answers who the person is and what they may do, at their first sign-in', async () => {
    const id = await seedPerson(t.db, org, { email: 'mina@example.test', displayName: 'Mina' });
    await t.db
      .insert(schema.roleAssignments)
      .values({ organisationId: org, userId: id, role: 'manager' });

    const res = await me({ sub: 'mina-subject', email: 'Mina@Example.test' });

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      id,
      organisationId: org,
      email: 'mina@example.test',
      displayName: 'Mina',
      roles: ['manager'],
      permissions: ['people.read', 'progress.read'],
    });
    expect(MeResponse.parse(res.body)).toEqual(res.body);
  });
});

describe('the first admin', () => {
  it('named in the settings signs in and may do everything', async () => {
    const idp = await startIdentityProvider();
    const t = await openTestDb();
    const verify = createTokenVerifier({
      issuer: ISSUER,
      jwksUrl: idp.jwksUrl,
      audience: AUDIENCE,
    });
    const authenticate = createAuthenticate(verify, (claims) => loadPrincipal(t.db, claims));
    await ensureFirstAdmin(t.db, { BOOTSTRAP_ADMIN_EMAIL: 'owner@example.test' }, quiet);
    const token = await idp.token({ sub: 'owner-subject', email: 'owner@example.test' });

    const res = await request(createApp({ authenticate }))
      .get('/me')
      .set('authorization', `Bearer ${token}`);

    expect(res.body).toMatchObject({ roles: ['it_admin'], permissions: [...PERMISSIONS] });
    await idp.close();
    await t.close();
  });
});
