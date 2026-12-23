import { FIXTURES } from '../mock-api/people-data';
import type { Persona } from '../mock-api/personas';
import { ADMIN_SIGN_IN, HOME_HEADING } from './admin-shell-page';

export interface AppRoute {
  name: string;
  path: string;
  heading: string | RegExp;
  /** Who is signed in, as the mock API knows them. Left out: nobody is. */
  persona?: Persona;
}

type Section = Omit<AppRoute, 'persona'>;
// The id is the mock API's (see mock-api/courses.ts). The link course has its own journeys.
const LEARNER_COURSES: readonly Section[] = [
  {
    name: 'video course',
    path: '/courses/1a1a1a1a-0000-4000-8000-000000000001',
    heading: 'Fire safety basics',
  },
];

const HOME: Section = { name: 'admin home', path: '/admin', heading: HOME_HEADING };
const PEOPLE: Section = { name: 'admin people', path: '/admin/people', heading: 'Your people' };
const ANALYTICS: Section = {
  name: 'admin analytics',
  path: '/admin/analytics',
  heading: 'Analytics',
};
// The other not-built pages draw the same component; the unit tests open every one of them.
const ADMIN_SECTIONS: readonly Section[] = [
  HOME,
  { name: 'setup wizard', path: '/admin/setup', heading: 'How should people sign in?' },
  PEOPLE,
  { name: 'admin teams', path: '/admin/organisation', heading: 'Teams' },
  { name: 'admin courses', path: '/admin/courses', heading: 'Your courses' },
  ANALYTICS,
  { name: 'admin roles', path: '/admin/roles', heading: 'Who can do what' },
  {
    name: 'admin connectors',
    path: '/admin/settings/connectors',
    heading: /added, all read-only$/,
  },
  {
    name: 'admin audit log',
    path: '/admin/settings/audit-log',
    heading: 'Every change, newest first',
  },
];
const PEOPLE_PAGES: readonly Section[] = [
  { name: 'admin add a person', path: '/admin/people/new', heading: 'Add a person' },
  { name: 'admin one person', path: `/admin/people/${FIXTURES.plain}`, heading: 'Grace Mbeki' },
];
const MANAGER_SECTIONS: readonly Section[] = [HOME, PEOPLE, ANALYTICS];

// The other learner pages are opened, at every size, by the learner frame's journeys.
const LEARNER_SECTIONS: readonly Section[] = [
  { name: 'learner home', path: '/', heading: 'Home' },
  { name: 'learner courses', path: '/courses', heading: 'My courses' },
];

const as = (persona: Persona, who: string, routes: readonly Section[]) =>
  routes.map((route) => ({ ...route, name: `${route.name} as ${who}`, persona }));

export const APP_ROUTES: readonly AppRoute[] = [
  { name: 'learner home, signed out', path: '/', heading: 'Sign in to keep learning' },
  ...as('learner', 'learner', LEARNER_SECTIONS),
  ...as('learner', 'learner', LEARNER_COURSES),
  { name: 'admin, signed out', path: '/admin', heading: ADMIN_SIGN_IN },
  ...as('it-admin', 'IT admin', ADMIN_SECTIONS),
  ...as('it-admin', 'IT admin', PEOPLE_PAGES),
  ...as('manager', 'manager', MANAGER_SECTIONS),
];
