import { type Cmi5RuleCode, type Cmi5RuleProblem } from './types.js';

export type Problem = Omit<Cmi5RuleProblem, 'index'>;

export function problem(
  code: Cmi5RuleCode,
  section: string,
  message: string,
  status: 400 | 403 = 400,
): Problem {
  return { code, clause: `cmi5 ${section}`, message, status };
}
