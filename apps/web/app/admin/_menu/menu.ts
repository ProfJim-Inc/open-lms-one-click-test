import type { Permission } from '@open-lms/contracts';
import type { MakerIconName } from '@open-lms/maker-ui';
import { MODULE_ENTRIES } from './extensions';

/** A design-system glyph, or one of the few the admin area draws itself (see `_ui/AdminIcon`). */
export type AdminOwnIconName = 'orgTree' | 'cog' | 'bars' | 'bookOpen' | 'shieldCheck';
export type AdminIconName = MakerIconName | AdminOwnIconName;

export interface AdminMenuEntry {
  /** Stable name; the page at `path` declares itself with it: `adminPage('<key>', ...)`. */
  key: string;
  label: string;
  /** The page's address, under `/admin`. */
  path: string;
  icon: AdminIconName;
  /** Who sees the entry and may open its page. Null: anyone with some admin access. */
  permission: Permission | null;
  /** `unit`: a person who holds `permission` over some unit, not only across the organisation, may open it. */
  over?: 'unit';
  /** Set on a page drawn as a tab under one rail item, such as the settings pages. */
  section?: AdminSectionKey;
  /** One line on what the section is for. */
  summary: string;
}

export interface AdminMenuGroup {
  key: string;
  label: string;
  entries: readonly AdminMenuEntry[];
}

export const ADMIN_HOME = '/admin';

export type AdminSectionKey = 'settings';

/** A rail item that holds several pages as tabs. It is shown when the person may open one of them. */
export interface AdminSection {
  key: AdminSectionKey;
  label: string;
  /** The address its pages sit under. */
  path: string;
  icon: AdminIconName;
  summary: string;
}

export const ADMIN_SECTIONS: Readonly<Record<AdminSectionKey, AdminSection>> = {
  settings: {
    key: 'settings',
    label: 'Settings',
    path: '/admin/settings',
    icon: 'cog',
    summary: 'Connectors, sign-in, AI and the audit log.',
  },
};

const PLATFORM = 'platform.manage';
const CORE_ENTRIES: readonly AdminMenuEntry[] = [
  {
    key: 'overview',
    label: 'Home',
    path: ADMIN_HOME,
    icon: 'home',
    permission: null,
    summary: 'Where the admin area starts.',
  },
  {
    key: 'people',
    label: 'People',
    path: '/admin/people',
    icon: 'users',
    permission: 'people.read',
    over: 'unit',
    summary: 'Add people, put them in groups, turn accounts on and off.',
  },
  {
    key: 'organisation',
    label: 'Teams',
    path: '/admin/organisation',
    icon: 'orgTree',
    permission: 'people.read',
    over: 'unit',
    summary: 'The tree of divisions and teams, who is in each and who manages it.',
  },
  {
    key: 'courses',
    label: 'Courses',
    path: '/admin/courses',
    icon: 'bookOpen',
    permission: 'courses.manage',
    summary: 'Courses and learning paths, and what is inside them.',
  },
  {
    key: 'analytics',
    label: 'Analytics',
    path: '/admin/analytics',
    icon: 'bars',
    permission: 'progress.read',
    over: 'unit',
    summary: 'Who is learning what, and how far they are.',
  },
  {
    key: 'roles',
    label: 'Roles',
    path: '/admin/roles',
    icon: 'shieldCheck',
    permission: 'roles.manage',
    summary: 'Who is an admin, a creator, a manager or an auditor.',
  },
  {
    key: 'brand',
    label: 'Brand',
    path: '/admin/brand',
    icon: 'palette',
    permission: 'org.manage',
    summary: 'How the learning site looks to your people.',
  },
  {
    key: 'connectors',
    label: 'Connectors',
    path: '/admin/settings/connectors',
    icon: 'sliders',
    permission: 'context.manage',
    section: 'settings',
    summary: 'The tools this LMS reads from, and what it may share with them.',
  },
  {
    key: 'mcp',
    label: 'MCP',
    path: '/admin/settings/mcp',
    icon: 'sliders',
    permission: PLATFORM,
    section: 'settings',
    summary: 'Manage how learners connect external tools to their learning data.',
  },
  {
    key: 'outside-tools',
    label: 'Outside tools',
    path: '/admin/settings/outside-tools',
    icon: 'expand',
    permission: PLATFORM,
    section: 'settings',
    summary: 'Learning tools outside this LMS that a course can open, and what each may know.',
  },
  {
    key: 'sign-in',
    label: 'Sign-in',
    path: '/admin/settings/sign-in',
    icon: 'key',
    // The sync tokens on it still need `platform.manage` (settings/sign-in/_state/load.ts).
    permission: 'roles.manage',
    section: 'settings',
    summary: 'How people sign in: with your company account or a password.',
  },
  {
    key: 'ai',
    label: 'AI provider',
    path: '/admin/settings/ai',
    icon: 'chat',
    permission: PLATFORM,
    section: 'settings',
    summary: 'Whose AI your AI features use, and its key.',
  },
  {
    key: 'ai-coach',
    label: 'AI coach',
    path: '/admin/settings/ai-coach',
    icon: 'chat',
    permission: 'org.manage',
    section: 'settings',
    summary: 'The coach your people see on every learning page.',
  },
  {
    key: 'audit',
    label: 'Audit log',
    path: '/admin/settings/audit-log',
    icon: 'clock',
    permission: 'audit.read',
    section: 'settings',
    summary: 'A record of who changed what, and when.',
  },
];

/** The whole admin menu. The shell, the guard and the home page all read this one list. */
export const ADMIN_MENU: readonly AdminMenuGroup[] = [
  { key: 'administration', label: 'Administration', entries: CORE_ENTRIES },
  { key: 'modules', label: 'More', entries: MODULE_ENTRIES },
];

export const entriesOf = (menu: readonly AdminMenuGroup[]): AdminMenuEntry[] =>
  menu.flatMap((group) => [...group.entries]);

/** The entry a page declared itself with. An unknown key is a mistake in the page, so it throws. */
export function entryByKey(
  key: string,
  menu: readonly AdminMenuGroup[] = ADMIN_MENU,
): AdminMenuEntry {
  const entry = entriesOf(menu).find((candidate) => candidate.key === key);
  if (!entry) {
    throw new Error(`No admin menu entry has the key "${key}".`);
  }
  return entry;
}
