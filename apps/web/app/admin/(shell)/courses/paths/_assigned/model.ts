import { MAX_DUE_DAYS, type Assignment, type DueDate } from '@open-lms/contracts';
import { dueText } from '../_copy/paths';
import { COPY as C } from './copy';

export interface AssignmentRow {
  id: string;
  name: string;
  caption: string;
  due: DueDate;
}

function whoOf(target: Assignment['target']): { name: string; caption: string } {
  switch (target.kind) {
    case 'person':
      return { name: target.name, caption: C.personCaption };
    case 'group':
      return { name: target.name, caption: C.group };
    case 'unit':
      return {
        name: target.name,
        caption: target.includeDescendants ? C.teamBelow : C.teamAlone,
      };
    default:
      return { name: C.everyoneName, caption: C.everyoneCaption };
  }
}

export function toRow({ id, target, due }: Assignment): AssignmentRow {
  const { name, caption } = whoOf(target);
  return { id, name, caption: `${caption} • ${dueText(due)}`, due };
}

/** What the due date fields hold while someone fills them in. */
export interface DueDraft {
  kind: DueDate['kind'];
  /** "2027-01-14", as a date field gives it. */
  date: string;
  days: string;
}

export const NO_DUE: DueDraft = { kind: 'none', date: '', days: '' };
const DATE_LENGTH = 10;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const WHOLE = /^\d+$/;
// The pages show dates in UTC, so a date lasts until it ends there.
const END_OF_DAY = 'T23:59:59.000Z';

export function draftOf(due: DueDate): DueDraft {
  switch (due.kind) {
    case 'fixed':
      return {
        ...NO_DUE,
        kind: 'fixed',
        date: new Date(due.at).toISOString().slice(0, DATE_LENGTH),
      };
    case 'relative':
      return { ...NO_DUE, kind: 'relative', days: String(due.days) };
    default:
      return NO_DUE;
  }
}

/** The due date the fields hold, or null while they hold none that can be saved. */
export function dueOf({ kind, date, days }: DueDraft, now: Date = new Date()): DueDate | null {
  if (kind === 'none') {
    return { kind };
  }
  if (kind === 'relative') {
    const count = Number(days);
    const fits = WHOLE.test(days.trim()) && count >= 1 && count <= MAX_DUE_DAYS;
    return fits ? { kind, days: count } : null;
  }
  const at = `${date}${END_OF_DAY}`;
  return DATE.test(date) && Date.parse(at) > now.getTime() ? { kind, at } : null;
}
