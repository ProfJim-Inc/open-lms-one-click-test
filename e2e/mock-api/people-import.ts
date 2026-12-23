// Importing people from a CSV file, as the real API does it (apps/api/src/people/import): the same
// outcomes and reasons. It reads one file at a time and only what a test's file needs.
import type {
  ImportCheckResponse,
  ImportFileProblem,
  ImportReason,
  ImportResponse,
  ImportRow,
  Person,
  Role,
} from '@open-lms/contracts';
import { failure, type Answer } from './answers.ts';
import { treeNow } from './org-tree.ts';
import type { Tree } from './org-tree-data.ts';
import { codesForImport } from './people-import-code.ts';
import { bad, readEmail } from './people-input.ts';
import { BY_HAND, createPerson, LIMITS } from './people-rules.ts';
import type { Call, Route } from './people.ts';

const ROWS_SHOWN = 500;
const COLUMNS = ['email', 'name', 'team', 'role'] as const;
type Column = (typeof COLUMNS)[number];
type Cells = Record<Column, string>;

const ROLE_NAMES: Readonly<Record<string, Role>> = {
  'it admin': 'it_admin',
  it_admin: 'it_admin',
  admin: 'admin',
  creator: 'author',
  author: 'author',
  manager: 'manager',
  auditor: 'auditor',
};
const NO_ROLE = ['', 'learner'];

/** The cells of one line. Quotes may hold the separator; a line break in them is not read. */
function cellsOf(line: string, separator: string): string[] {
  const cells: string[] = [];
  let cell = '';
  let quoted = false;
  let before = '';
  for (const sign of line) {
    if (sign === '"') {
      quoted = !quoted;
      // A doubled quote inside quotes stands for one.
      cell += quoted && before === '"' ? sign : '';
    } else if (sign === separator && !quoted) {
      cells.push(cell);
      cell = '';
    } else {
      cell += sign;
    }
    before = sign;
  }
  return [...cells, cell].map((each) => each.trim());
}

interface FileLine {
  line: number;
  cells: Cells;
  extra: boolean;
}
type ReadFile = { lines: FileLine[]; ignored: string[] } | { problem: ImportFileProblem };

function readFile(text: string): ReadFile {
  const [first = '', ...rest] = text.replace(/^\uFEFF/, '').split(/\r\n|\n/);
  if (first.trim() === '') {
    return { problem: 'file.empty' };
  }
  const separator = [',', ';', '\t'].find((sign) =>
    cellsOf(first, sign).some((name) => name.toLowerCase() === 'email'),
  );
  if (separator === undefined) {
    return { problem: 'file.columns' };
  }
  const names = cellsOf(first, separator).map((name) => name.toLowerCase());
  const lines = rest.flatMap((whole, at): FileLine[] => {
    const found = cellsOf(whole, separator);
    const cell = (column: Column): string => found[names.indexOf(column)] ?? '';
    const cells = {
      email: cell('email'),
      name: cell('name'),
      team: cell('team'),
      role: cell('role'),
    };
    const extra = found.slice(names.length).some((more) => more !== '');
    return whole.trim() === '' ? [] : [{ line: at + 2, cells, extra }];
  });
  const isKnown = (name: string): boolean => (COLUMNS as readonly string[]).includes(name);
  return lines.length === 0
    ? { problem: 'file.empty' }
    : { lines, ignored: names.filter((name) => !isKnown(name)) };
}

interface Known {
  people: readonly Person[];
  tree: Tree;
  seen: Set<string>;
}

function teamProblem(name: string, tree: Tree): ImportReason | undefined {
  const asked = name.toLowerCase();
  const named = [...tree.units.values()].filter((unit) => unit.name.toLowerCase() === asked);
  if (name === '' || named.length === 1) {
    return undefined;
  }
  return named.length === 0 ? 'unknown_team' : 'ambiguous_team';
}

function roleProblem(name: string): ImportReason | undefined {
  const asked = name.toLowerCase();
  if (NO_ROLE.includes(asked)) {
    return undefined;
  }
  const role = ROLE_NAMES[asked];
  if (role === undefined) {
    return 'unknown_role';
  }
  return role === 'it_admin' ? 'role_not_allowed' : undefined;
}

function emailProblem({ cells, extra }: FileLine, seen: Set<string>): ImportReason | undefined {
  if (extra) {
    return 'extra_cells';
  }
  if (cells.email === '') {
    return 'no_email';
  }
  const email = readEmail(cells.email);
  if (email === undefined) {
    return 'invalid_email';
  }
  if (seen.has(email)) {
    return 'duplicate';
  }
  seen.add(email);
  return undefined;
}

function rowOf(read: FileLine, { people, tree, seen }: Known): ImportRow {
  const { line, cells } = read;
  const row = {
    line,
    email: cells.email,
    displayName: cells.name,
    team: cells.team,
    role: cells.role,
  };
  const refused = (reason: ImportReason): ImportRow => ({ ...row, outcome: 'refused', reason });
  const who = emailProblem(read, seen);
  if (who) {
    return refused(who);
  }
  if (people.some(({ email }) => email === readEmail(cells.email))) {
    return { ...row, outcome: 'existing' };
  }
  const name = cells.name.length > LIMITS.displayName ? 'invalid_name' : undefined;
  const reason = name ?? roleProblem(cells.role) ?? teamProblem(cells.team, tree);
  return reason ? refused(reason) : { ...row, outcome: 'new' };
}

type Judged = { rows: ImportRow[]; ignored: string[] } | { answer: Answer };

function judge(call: Call): Judged {
  const file = readFile(String(call.body));
  if ('problem' in file) {
    return { answer: failure('validation_failed', [bad(file.problem)]) };
  }
  const known = { people: call.state.people, tree: treeNow(call.token), seen: new Set<string>() };
  return { rows: file.lines.map((line) => rowOf(line, known)), ignored: file.ignored };
}

const of = (rows: readonly ImportRow[], outcome: ImportRow['outcome']): ImportRow[] =>
  rows.filter((row) => row.outcome === outcome);

function check(call: Call): Answer {
  const judged = judge(call);
  if ('answer' in judged) {
    return judged.answer;
  }
  const { rows, ignored } = judged;
  const refused = of(rows, 'refused');
  const others = rows.filter(({ outcome }) => outcome !== 'refused');
  const shown = others.slice(0, Math.max(0, ROWS_SHOWN - refused.length));
  const body: ImportCheckResponse = {
    counts: {
      new: of(rows, 'new').length,
      existing: of(rows, 'existing').length,
      refused: refused.length,
    },
    encoding: 'utf-8',
    ignoredColumns: ignored,
    rows: [...refused, ...shown],
    rowsLeftOut: others.length - shown.length,
  };
  return { status: 200, body };
}

const LOOK_AGAIN_MS = 50;

/** Adds them with the role the file gives. */
function addAll({ state, actorId }: Call, rows: readonly ImportRow[]): Person[] {
  const { people } = state;
  const now = new Date().toISOString();
  const scene = { people, actorId, permission: 'people.manage' as const, now };
  const before = people.length;
  for (const { email, displayName, role } of rows) {
    createPerson(scene, { email: email.toLowerCase(), displayName: displayName || null });
    const given = ROLE_NAMES[role.toLowerCase()];
    people.at(-1)?.roles.push(...(given ? [{ role: given, sources: [BY_HAND] }] : []));
  }
  return people.slice(before);
}

async function importAll(call: Call): Promise<Answer> {
  while (call.state.importHeld) {
    await new Promise((resolve) => setTimeout(resolve, LOOK_AGAIN_MS));
  }
  const judged = judge(call);
  if ('answer' in judged) {
    return judged.answer;
  }
  const skipped = of(judged.rows, 'refused').length;
  if (skipped > 0 && call.query.get('skipRefused') !== 'true') {
    return failure('conflict');
  }
  const added = addAll(call, of(judged.rows, 'new'));
  const { importCodes } = call.state;
  const body: ImportResponse = {
    added: added.length,
    existing: of(judged.rows, 'existing').length,
    skipped,
    ...(importCodes ? { signInCode: codesForImport(added, importCodes) } : {}),
  };
  return { status: 200, body };
}

export const IMPORT_ROUTES: Route[] = [
  {
    method: 'POST',
    pattern: /^\/people\/import\/check$/,
    access: 'people.manage',
    file: true,
    run: check,
  },
  {
    method: 'POST',
    pattern: /^\/people\/import$/,
    access: 'people.manage',
    file: true,
    run: importAll,
  },
];
