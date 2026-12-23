import {
  NewPersonBody,
  ROLES,
  type ImportOutcome,
  type ImportReason,
  type Role,
} from '@open-lms/contracts';
import { type ImportedPerson } from '@open-lms/db';
import { type ImportLine } from './lines.js';
import { type FindTeam } from './teams.js';

/** What the lines are held against. */
export interface Known {
  /** Emails someone in the organisation has already. */
  taken: ReadonlySet<string>;
  findTeam: FindTeam;
  mayGive: (role: Role) => boolean;
}

export interface Judged {
  line: ImportLine;
  outcome: ImportOutcome;
  reason?: ImportReason;
  /** Whom to add, for `new` only. */
  person?: ImportedPerson;
}

const DisplayName = NewPersonBody.shape.displayName;
const NO_ROLE = ['', 'learner'];
// The names the API uses, and those the admin pages show for them.
const ROLE_NAMES: ReadonlyMap<string, Role> = new Map<string, Role>([
  ...ROLES.map((role) => [role, role] as const),
  ['it admin', 'it_admin'],
  ['creator', 'author'],
]);

type Read<T> = { is: T } | ImportReason;

function readName(typed: string): Read<string | null> {
  if (typed === '') {
    return { is: null };
  }
  const name = DisplayName.safeParse(typed);
  return name.success ? { is: name.data } : 'invalid_name';
}

function readRole(typed: string, { mayGive }: Known): Read<Role | undefined> {
  const name = typed.toLowerCase();
  if (NO_ROLE.includes(name)) {
    return { is: undefined };
  }
  const role = ROLE_NAMES.get(name);
  if (!role) {
    return 'unknown_role';
  }
  return mayGive(role) ? { is: role } : 'role_not_allowed';
}

function readTeam(typed: string, { findTeam }: Known): Read<string | undefined> {
  if (typed === '') {
    return { is: undefined };
  }
  const team = findTeam(typed);
  return typeof team === 'string' ? team : { is: team.id };
}

/** What becomes of one line. Someone who is here already stays as they are, whatever else it says. */
export function judge(line: ImportLine, known: Known): Judged {
  const { email, problem, cells } = line;
  if (email === undefined) {
    return { line, outcome: 'refused', reason: problem };
  }
  if (known.taken.has(email)) {
    return { line, outcome: 'existing' };
  }
  const name = readName(cells.name);
  const role = readRole(cells.role, known);
  const unit = readTeam(cells.team, known);
  if (typeof name === 'string') {
    return { line, outcome: 'refused', reason: name };
  }
  if (typeof role === 'string') {
    return { line, outcome: 'refused', reason: role };
  }
  if (typeof unit === 'string') {
    return { line, outcome: 'refused', reason: unit };
  }
  const person = { email, displayName: name.is, role: role.is, unitId: unit.is };
  return { line, outcome: 'new', person };
}
