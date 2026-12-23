import type { SaveModulesBody } from '@open-lms/contracts';
import type { CourseModules } from '../../../../_api/course-shape';
import type { ModulesAnswer } from '../_actions/modules';
import type { Failure } from '../_actions/outcome';
import { savedOf } from './draft';
import { NO_CLASHES, type Clashes } from './merge';
import { asSent, isStored, reconcile, type Edit } from './edit';

export type SaveEnd =
  | { kind: 'saved'; modules: CourseModules }
  /**
   * Someone else saved in between. Both sides are in `edit`, and nothing of it is saved yet.
   */
  | { kind: 'merged'; edit: Edit; clashes: Clashes }
  | { kind: 'refused'; edit: Edit; failure: Failure };

/** The two calls it takes, so a test can answer them. */
export interface ModulesCalls {
  read: (courseId: string) => Promise<ModulesAnswer>;
  save: (courseId: string, body: SaveModulesBody) => Promise<ModulesAnswer>;
}

export interface SaveRun extends ModulesCalls {
  courseId: string;
  edit: Edit;
  /** Hears what is about to be sent, before it is. */
  onSend: (edit: Edit) => void;
}

/** Someone saving again and again would keep this going. After so many times the person decides. */
const ROUNDS = 3;
const LOST = { kind: 'unreachable' } as const;
const lost = (): ModulesAnswer => LOST;

const isUncertain = ({ kind }: Failure): boolean => kind === 'unreachable' || kind === 'failed';

async function send({ courseId, save, onSend }: SaveRun, edit: Edit): Promise<SaveEnd | null> {
  const sending = asSent(edit);
  onSend(sending);
  const body = { revision: edit.revision, modules: savedOf(edit.draft, edit.base) };
  const answer = await save(courseId, body).catch(lost);
  if (answer.kind === 'modules') {
    return { kind: 'saved', modules: answer.modules };
  }
  if (answer.kind === 'modules_changed') {
    return null;
  }
  const after = isUncertain(answer) ? sending : edit;
  return { kind: 'refused', edit: after, failure: answer };
}

/** Reads what is stored now and puts the changes on it. An end: there is nothing left to send. */
async function catchUp({ courseId, read }: SaveRun, edit: Edit): Promise<SaveEnd | Edit> {
  const answer = await read(courseId).catch(lost);
  if (answer.kind !== 'modules') {
    return { kind: 'refused', edit, failure: answer.kind === 'modules_changed' ? LOST : answer };
  }
  const next = reconcile(edit, answer.modules);
  if (next.isMerged) {
    return { kind: 'merged', edit: next.edit, clashes: next.clashes };
  }
  return isStored(next.edit) ? { kind: 'saved', modules: answer.modules } : next.edit;
}

/**
 * Saves the modules. When someone else saved first, their changes come in and the person decides
 * again, unless the page looks the same either way. When the answer to an earlier try was lost,
 * what is stored is read first, so nothing is added twice.
 */
export async function saveEdit(run: SaveRun): Promise<SaveEnd> {
  let { edit } = run;
  for (let round = 0; round < ROUNDS; round += 1) {
    const next = edit.sent.length > 0 || round > 0 ? await catchUp(run, edit) : edit;
    if ('kind' in next) {
      return next;
    }
    edit = next;
    const end = await send(run, edit);
    if (end) {
      return end;
    }
  }
  return { kind: 'merged', edit, clashes: NO_CLASHES };
}
