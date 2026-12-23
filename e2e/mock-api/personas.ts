/**
 * The people the mock API knows. A test signs in as one by putting its key in the access-token
 * cookie; the mock answers `/me` for that key the way the real API would.
 */
export interface MockPerson {
  id: string;
  organisationId: string;
  email: string;
  displayName: string | null;
  roles: string[];
  permissions: string[];
  /** Roles held over one unit and everything below it. */
  unitRoles?: { orgUnitId: string; role: string; permissions: string[] }[];
  /** An admin role held back because this sign-in did not prove a one-time code. */
  adminNeedsCode?: 'local' | 'school';
}

export interface MockFailure {
  status: number;
  code: string;
}

const ORGANISATION = '9b2f6c1e-1d7a-4a39-8a44-6f6f3a2b7c22';
const ALL_PERMISSIONS = [
  'people.read',
  'people.manage',
  'org.manage',
  'roles.manage',
  'courses.manage',
  'enrolments.manage',
  'progress.read',
  'context.manage',
  'audit.read',
  'platform.manage',
];

const MANAGER = {
  id: '0c1d7e2b-6c0a-4e59-b0a4-1f2a3b4c5d66',
  organisationId: ORGANISATION,
  email: 'daniel.okafor@example.org',
  displayName: 'Daniel Okafor',
  roles: ['manager'],
  permissions: ['people.read', 'progress.read'],
} satisfies MockPerson;

export const PEOPLE = {
  'it-admin': {
    id: '5f0c2a52-8f0e-4d5e-9a57-2f1f8f0c0a11',
    organisationId: ORGANISATION,
    email: 'asha.rao@example.org',
    displayName: 'Asha Rao',
    roles: ['it_admin', 'author'],
    permissions: ALL_PERMISSIONS,
  },
  // The first admin of a new install: nobody has set this organisation up yet.
  'new-admin': {
    id: '7e8f9a0b-1c2d-4e3f-8a4b-5c6d7e8f9a0b',
    organisationId: 'c3d4e5f6-0a1b-4c2d-9e3f-4a5b6c7d8e9f',
    email: 'nadia.haas@example.org',
    displayName: 'Nadia Haas',
    roles: ['it_admin'],
    permissions: ALL_PERMISSIONS,
  },
  admin: {
    id: '2b6e4c1a-9d3f-4e7b-8a12-6c5d4e3f2a10',
    organisationId: ORGANISATION,
    email: 'priya.shah@example.org',
    displayName: 'Priya Shah',
    roles: ['admin', 'author'],
    permissions: ALL_PERMISSIONS.filter((permission) => permission !== 'platform.manage'),
  },
  // Not one of the people the mock lists: only their permissions matter to the journeys.
  author: {
    id: '6d5c4b3a-2f1e-4d0c-9b8a-7f6e5d4c3b2a',
    organisationId: ORGANISATION,
    email: 'mara.voss@example.org',
    displayName: 'Mara Voss',
    roles: ['author'],
    permissions: ['courses.manage'],
  },
  manager: MANAGER,
  auditor: {
    id: '2e3f4a5b-6c7d-4e8f-9a0b-1c2d3e4f5a6b',
    organisationId: ORGANISATION,
    email: 'helga.brandt@example.org',
    displayName: 'Helga Brandt',
    roles: ['auditor'],
    permissions: ['people.read', 'progress.read', 'audit.read'],
  },
  // Manages Engineering (see org-tree-data.ts) and nothing across the organisation.
  'unit-manager': {
    id: '4c5d6e7f-8a9b-4c0d-a1e2-3f4a5b6c7d8e',
    organisationId: ORGANISATION,
    email: 'tomas.varga@example.org',
    displayName: 'Tomas Varga',
    roles: [],
    permissions: [],
    unitRoles: [
      {
        orgUnitId: 'aaaaaaaa-0000-4000-8000-000000000005',
        role: 'manager',
        permissions: ['people.read', 'progress.read'],
      },
    ],
  },
  learner: {
    id: '7a8b9c0d-1e2f-4a3b-8c4d-5e6f7a8b9c0d',
    organisationId: ORGANISATION,
    email: 'li.wei@example.org',
    displayName: 'Li Wei',
    roles: [],
    permissions: [],
  },
  // Was given the admin role in the LMS and signed in with only a password.
  'admin-without-code': {
    id: 'a1b2c3d4-5e6f-4a7b-8c9d-0e1f2a3b4c5d',
    organisationId: ORGANISATION,
    email: 'ines.duarte@example.org',
    displayName: 'Ines Duarte',
    roles: [],
    permissions: [],
    adminNeedsCode: 'local',
  },
  // The manager above when they are an admin too, also without a code: the manager role works.
  'manager-without-code': { ...MANAGER, adminNeedsCode: 'local' },
  // The same person signed in through their school: a person checks their code first.
  'school-manager-without-code': { ...MANAGER, adminNeedsCode: 'school' },
  'school-admin-without-code': {
    id: 'b2c3d4e5-6f7a-4b8c-9d0e-1f2a3b4c5d6e',
    organisationId: ORGANISATION,
    email: 'omar.nasser@example.org',
    displayName: 'Omar Nasser',
    roles: [],
    permissions: [],
    adminNeedsCode: 'school',
  },
  // Enrolled in nothing yet.
  'new-learner': {
    id: '8b9c0d1e-2f3a-4b4c-9d5e-6f7a8b9c0d1e',
    organisationId: ORGANISATION,
    email: 'sam.osei@example.org',
    displayName: 'Sam Osei',
    roles: [],
    permissions: [],
  },
  // Enrolled in one course, not started.
  'starting-learner': {
    id: '6a7b8c9d-0e1f-4a2b-93c4-5d6e7f8a9b0c',
    organisationId: ORGANISATION,
    email: 'jonas.berg@example.org',
    displayName: 'Jonas Berg',
    roles: [],
    permissions: [],
  },
  // Has finished every course.
  'finished-learner': {
    id: '7b8c9d0e-1f2a-4b3c-a4d5-6e7f8a9b0c1d',
    organisationId: ORGANISATION,
    email: 'leila.amari@example.org',
    displayName: 'Leila Amari',
    roles: [],
    permissions: [],
  },
  // Enrolled in the one course that plays an uploaded file.
  'video-learner': {
    id: 'ad1e2f3a-4b5c-4d6e-8f7a-8b9c0d1e2f3a',
    organisationId: ORGANISATION,
    email: 'noor.haddad@example.org',
    displayName: 'Noor Haddad',
    roles: [],
    permissions: [],
  },
  // Added by the organisation's directory, which owns their name.
  'directory-learner': {
    id: '1d2e3f4a-5b6c-4d7e-8f90-a1b2c3d4e5f6',
    organisationId: ORGANISATION,
    email: 'elena.brandt@example.org',
    displayName: 'Elena Brandt',
    roles: [],
    permissions: [],
  },
  // Enrolled in more courses than one page of the list holds.
  'busy-learner': {
    id: '9c0d1e2f-3a4b-4c5d-8e6f-7a8b9c0d1e2f',
    organisationId: ORGANISATION,
    email: 'maria.silva@example.org',
    displayName: 'Maria Silva',
    roles: [],
    permissions: [],
  },
  // On learning paths, one of them overdue, with a course that is on none.
  'path-learner': {
    id: '5f6a7b8c-9d0e-4f1a-8b2c-3d4e5f6a7b8c',
    organisationId: ORGANISATION,
    email: 'ines.moreau@example.org',
    displayName: 'Ines Moreau',
    roles: [],
    permissions: [],
  },
  // On one path with more courses than the first page of My courses holds.
  'long-path-learner': {
    id: '6a7b8c9d-0e1f-4a2b-9c3d-4e5f6a7b8c9d',
    organisationId: ORGANISATION,
    email: 'joao.lind@example.org',
    displayName: 'Joao Lind',
    roles: [],
    permissions: [],
  },
  // Enrolled in SCORM and cmi5 packages only.
  'package-learner': {
    id: '4e5f6a7b-8c9d-4e0f-b1a2-3c4d5e6f7a8b',
    organisationId: ORGANISATION,
    email: 'tomas.novak@example.org',
    displayName: 'Tomas Novak',
    roles: [],
    permissions: [],
  },
  // Enrolled in courses made of modules only.
  'modules-learner': {
    id: '5f6a7b8c-9d0e-4f1a-82b3-4d5e6f7a8b9c',
    organisationId: ORGANISATION,
    email: 'ines.moreau@example.org',
    displayName: 'Ines Moreau',
    roles: [],
    permissions: [],
  },
  // On one path of courses made of modules.
  'modules-path-learner': {
    id: '7b8c9d0e-1f2a-4b3c-8d4e-5f6a7b8c9d0e',
    organisationId: ORGANISATION,
    email: 'aino.berg@example.org',
    displayName: 'Aino Berg',
    roles: [],
    permissions: [],
  },
  // An API newer than this web build: names the web app has never heard of.
  'newer-api': {
    id: '3d4e5f6a-7b8c-4d9e-a0f1-2b3c4d5e6f7a',
    organisationId: ORGANISATION,
    email: 'noor.haddad@example.org',
    displayName: null,
    roles: ['manager', 'librarian'],
    permissions: ['people.read', 'reports.export'],
  },
} satisfies Record<string, MockPerson>;

export const FAILURES = {
  expired: { status: 401, code: 'unauthenticated' },
  'not-registered': { status: 403, code: 'not_registered' },
  'email-not-verified': { status: 403, code: 'email_not_verified' },
  deactivated: { status: 403, code: 'deactivated' },
  forbidden: { status: 403, code: 'forbidden' },
  'auth-down': { status: 503, code: 'auth_unavailable' },
  broken: { status: 500, code: 'internal' },
} satisfies Record<string, MockFailure>;

/** The mock drops the connection for this key, as a dead network would. */
export const UNREACHABLE = 'unreachable';

export type PersonKey = keyof typeof PEOPLE;
export type FailureKey = keyof typeof FAILURES;
export type Persona = PersonKey | FailureKey | typeof UNREACHABLE;

// Read here only, so the server, the readiness check and the counter helper always agree.
export const MOCK_API_PORT = Number(process.env.MOCK_API_PORT ?? 4010);
export const BROKEN_REQUEST_ID = 'req-e2e-500';
