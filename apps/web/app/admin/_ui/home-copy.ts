export const HOME_COPY = {
  setup: 'Your organisation’s setup is unfinished.',
  openSetup: 'Open setup',
  newCourse: 'New course',
  courses: 'Your courses',
  results: 'How learning is going',
  seeAll: 'See all',
  coursesEmptyTitle: 'No courses yet',
  coursesEmptyBody: 'Add a course from a link, a video or a package, and it shows here.',
  resultsEmptyBody: 'Courses show here once someone adds them.',
  coursesFailedTitle: 'Courses could not be shown',
  coursesFailedBody: 'Open Courses to try again.',
  resultsFailedBody: 'Open Analytics to try again.',
  activity: 'Recent activity',
  auditLog: 'Audit log',
  auditEmptyTitle: 'No changes yet',
  auditEmptyBody: 'Changes to people, roles and groups will show here.',
  activityFailedTitle: 'Recent activity did not load',
  activityFailedBody: 'The rest of this page works. Nothing was lost.',
} as const;

/** The line under the greeting, for what this person can do here. */
export function leadFor(courses: boolean, analytics: boolean): string {
  if (courses && analytics) {
    return 'Make a course, or see how your people are doing.';
  }
  if (courses) {
    return 'Make a course for your people.';
  }
  return analytics ? 'See how your people are doing.' : 'Pick a section from the menu.';
}

/** "Good morning" before noon, "Good afternoon" before six, then "Good evening". */
export function greetingAt(hour: number): string {
  if (hour < 12) {
    return 'Good morning';
  }
  return hour < 18 ? 'Good afternoon' : 'Good evening';
}

/** "Tuesday, 22 December". */
export function dateLine(date: Date): string {
  const parts = new Intl.DateTimeFormat('en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).formatToParts(date);
  const part = (type: Intl.DateTimeFormatPartTypes): string =>
    parts.find((candidate) => candidate.type === type)?.value ?? '';
  return `${part('weekday')}, ${part('day')} ${part('month')}`;
}

/** The first word of a display name. Null for an email, which stands in for a missing name. */
export const firstNameOf = (name: string): string | null =>
  name.includes('@') ? null : name.trim().split(/\s+/)[0] || null;

/** "Good morning, Priya", or "Good morning" to a person whose name is not known. */
export function greetingFor(name: string, hour: number): string {
  const firstName = firstNameOf(name);
  return firstName ? `${greetingAt(hour)}, ${firstName}` : greetingAt(hour);
}
