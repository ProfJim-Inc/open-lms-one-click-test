/** What the person looking may do around a course. It only decides what is offered: the API decides. */
export interface Abilities {
  /** See who is enrolled and how far they are. An author cannot. */
  readProgress: boolean;
  /** Choosing people means searching for them, so this needs both permissions. */
  enrol: boolean;
  /** Take the course from a person, a group or a team, and see which groups and teams have it. */
  remove: boolean;
}

export function abilitiesOf(permissions: readonly string[]): Abilities {
  const manage = permissions.includes('enrolments.manage');
  return {
    readProgress: permissions.includes('progress.read'),
    enrol: manage && permissions.includes('people.read'),
    remove: manage,
  };
}
