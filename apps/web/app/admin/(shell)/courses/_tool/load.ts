import 'server-only';
import type { LtiToolChoices } from '@open-lms/contracts';
import { fetchToolChoices } from '../../../../_api/lti-tools';
import { problemOf, type ListProblem } from '../../../_list/problem';

export type ToolChoice = LtiToolChoices['items'][number];
export type ToolChoicesView =
  { kind: 'list'; tools: ToolChoice[] } | { kind: 'problem'; problem: ListProblem };

/** The tools a course author can choose from, by name. */
export async function loadToolChoices(): Promise<ToolChoicesView> {
  const answer = await fetchToolChoices();
  return answer.ok
    ? { kind: 'list', tools: answer.data.items }
    : { kind: 'problem', problem: problemOf(answer) };
}

/** Whether to offer a tool at all. Not knowing is no reason to hold up a new course. */
export async function hasTools(): Promise<boolean> {
  const view = await loadToolChoices();
  return view.kind === 'list' && view.tools.length > 0;
}
