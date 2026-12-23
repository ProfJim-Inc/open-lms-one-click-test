export type RuleTarget =
  | { kind: 'group'; groupId: string }
  | { kind: 'unit'; orgUnitId: string; includeDescendants: boolean }
  | { kind: 'organisation' };

export type NamedRuleTarget =
  | { kind: 'group'; groupId: string; name: string }
  | { kind: 'unit'; orgUnitId: string; includeDescendants: boolean; name: string }
  | { kind: 'organisation' };

export interface RuleRecord {
  id: string;
  courseId: string;
  target: NamedRuleTarget;
  createdAt: Date;
}

/** The last rule of a page. `at` is when it was made as text, to the microsecond. */
export interface RuleKey {
  at: string;
  id: string;
}

export interface RuleOfCourse {
  organisationId: string;
  courseId: string;
  target: RuleTarget;
}
