const KEPT_BY: Readonly<Record<string, string>> = {
  rule: 'an enrollment rule',
  path: 'a learning path',
};

export const counted = (count: string, one: string, many: string): string =>
  `${count} ${count === '1' ? one : many}`;

/** The lines about enrolling people and about the people in a group. */
export const MEMBERSHIP_DETAILS: Readonly<Record<string, (value: string[]) => string>> = {
  keptBy: ([keeper = '']) => `Still enrolled by ${KEPT_BY[keeper] ?? keeper}`,
  added: ([count = '']) => `${counted(count, 'person', 'people')} added`,
  people: ([count = '']) => counted(count, 'person', 'people'),
  members: ([count = '']) => `Had ${counted(count, 'person', 'people')} in it`,
  existing: ([count = '']) => `${counted(count, 'person was', 'people were')} already here`,
};

/** Details that only count people. */
export const PEOPLE_COUNTS: readonly string[] = ['added', 'existing', 'people', 'members'];
