import {
  IMPORT_LIMITS,
  type ImportCheckResponse,
  type ImportOutcome,
  type ImportResponse,
  type ImportRow,
  type Role,
} from '@open-lms/contracts';
import {
  importPeople,
  listUnitNames,
  takenEmails,
  type AddedPerson,
  type Database,
  type ImportRefusal,
  type PeopleActor,
} from '@open-lms/db';
import { type Principal } from '../../auth/principal.js';
import { ApiError } from '../../errors.js';
import { type RawBody } from '../../http/raw-body.js';
import { refusalOf } from '../answer.js';
import { peoplePolicy } from '../policy.js';
import { readUpload } from './body.js';
import { codesForImport, type ImportDeps } from './codes.js';
import { judge, type Judged } from './judge.js';
import { readFile, type ImportLine } from './lines.js';
import { teamFinder } from './teams.js';

const RULES = { people: peoplePolicy('people.manage'), roles: peoplePolicy('roles.manage') };

// As when a role is given by hand, and never the IT admin role: a file is too easy to get wrong.
const mayGive =
  ({ roles }: Principal) =>
  (role: Role): boolean =>
    role !== RULES.roles.protectedRole &&
    RULES.roles.mayAct(roles) &&
    RULES.roles.mayAssign(roles, role);

/** Holds every line against the organisation as it is now. Changes nothing. */
async function judgeLines(
  db: Database,
  principal: Principal,
  lines: readonly ImportLine[],
): Promise<Judged[]> {
  const { organisationId } = principal;
  const emails = lines.flatMap(({ email }) => email ?? []);
  const teams = lines.some(({ cells }) => cells.team !== '');
  const known = {
    taken: await takenEmails(db, organisationId, emails),
    findTeam: teamFinder(teams ? await listUnitNames(db, organisationId) : []),
    mayGive: mayGive(principal),
  };
  return lines.map((line) => judge(line, known));
}

const howMany = (judged: readonly Judged[], outcome: ImportOutcome): number =>
  judged.filter((one) => one.outcome === outcome).length;

const toRow = ({ line, outcome, reason }: Judged): ImportRow => ({
  line: line.line,
  email: line.cells.email,
  displayName: line.cells.name,
  team: line.cells.team,
  role: line.cells.role,
  outcome,
  ...(reason ? { reason } : {}),
});

/** What an import of this file would do. */
export async function checkImport(
  db: Database,
  principal: Principal,
  raw: RawBody,
): Promise<ImportCheckResponse> {
  const file = readFile(await readUpload(raw));
  const judged = await judgeLines(db, principal, file.lines);
  const refused = judged.filter(({ outcome }) => outcome === 'refused');
  const others = judged.filter(({ outcome }) => outcome !== 'refused');
  const room = Math.max(0, IMPORT_LIMITS.rowsShown - refused.length);
  const shown = [...refused, ...others.slice(0, room)];
  return {
    counts: {
      new: howMany(judged, 'new'),
      existing: howMany(judged, 'existing'),
      refused: refused.length,
    },
    encoding: file.encoding,
    ignoredColumns: file.ignoredColumns,
    rows: shown.map(toRow),
    rowsLeftOut: judged.length - shown.length,
  };
}

const conflict = (message: string) => () => new ApiError('conflict', message);
const REFUSALS: Record<ImportRefusal, () => ApiError> = {
  not_allowed: () => refusalOf('not_allowed'),
  role_above_actor: () => refusalOf('role_above_actor'),
  gone: conflict('Something the file names was deleted a moment ago. Check the file again.'),
  busy: conflict('Someone else is changing people right now. Nothing was imported. Try again.'),
};

interface Asked {
  principal: Principal;
  actor: PeopleActor;
  skipRefused: boolean;
}

interface Imported extends Omit<ImportResponse, 'added'> {
  added: AddedPerson[];
}

async function importLines(
  db: Database,
  { principal, actor, skipRefused }: Asked,
  lines: readonly ImportLine[],
): Promise<Imported | ImportRefusal> {
  const judged = await judgeLines(db, principal, lines);
  const skipped = howMany(judged, 'refused');
  if (skipped > 0 && !skipRefused) {
    throw conflict('Some lines cannot be imported, so nothing was. Check the file again.')();
  }
  const people = judged.flatMap(({ person }) => person ?? []);
  const known = howMany(judged, 'existing');
  const outcome = await importPeople(db, actor, RULES, { people, existing: known });
  if (!outcome.ok) {
    return outcome.refused;
  }
  const { added } = outcome;
  // Someone added since the lines were read is here already.
  return { added, existing: known + people.length - added.length, skipped };
}

// How often the lines are read again because a team they name was deleted in between.
const TRIES = 3;

/** Adds the new people of the file in one go: all of those that can be, or nobody at all. */
export async function importFile(
  deps: ImportDeps,
  asked: Asked,
  raw: RawBody,
): Promise<ImportResponse> {
  const { db } = deps;
  const { lines } = readFile(await readUpload(raw));
  let result = await importLines(db, asked, lines);
  for (let tries = 1; result === 'gone' && tries < TRIES; tries += 1) {
    result = await importLines(db, asked, lines);
  }
  if (typeof result === 'string') {
    throw REFUSALS[result]();
  }
  const { added, ...counts } = result;
  const signInCode = await codesForImport(deps, asked.principal.organisationId, added);
  return { added: added.length, ...counts, ...(signInCode ? { signInCode } : {}) };
}
