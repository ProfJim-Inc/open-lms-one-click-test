import type { PersonStatus } from '@open-lms/contracts';
import { GROUPS_PATH } from '../_list/list-state';

export const FIND_PATH = `${GROUPS_PATH}/find-people`;
/** People a picker asks for at a time: enough to choose from, few enough to read. */
export const FIND_PAGE_SIZE = 10;

/** A person as the add picker shows them. Nothing else about them reaches the browser. */
export interface PersonPick {
  id: string;
  name: string | null;
  email: string;
  status: PersonStatus;
}
export type FindProblem = 'too_long' | 'not_allowed' | 'signed_out' | 'unreachable' | 'failed';
export type FindResult =
  | { kind: 'found'; people: PersonPick[]; next: string | null }
  | { kind: 'problem'; reason: FindProblem };
