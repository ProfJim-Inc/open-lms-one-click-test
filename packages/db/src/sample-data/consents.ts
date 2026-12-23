import { CONTEXT_SOURCES, type consentEvents, type consents } from '../schema.js';
import { chance, daysBefore, pick, type SampleOptions } from './context.js';
import { SAMPLE_ORGANISATION_ID, sampleId } from './ids.js';
import { addedDaysAgo, hasLeft, hasSignedIn } from './people.js';

type NewEvent = typeof consentEvents.$inferInsert;
type NewConsent = typeof consents.$inferInsert;

/** The version of the notice text the sample people were shown. */
const NOTICE = 'sample-1';
const SOURCES = CONTEXT_SOURCES.length;

interface Answer {
  granted: boolean;
  daysAgo: number;
}

/**
 * The answers one person gave for one outside source, oldest first: none, one, or a yes and a no
 * when they changed their mind. Only someone who has signed in can have answered, on a day after
 * they were added, and someone who has left answered in their first days, before leaving.
 */
function answersOf(person: number, source: number): Answer[] {
  const slot = person * SOURCES + source;
  if (!hasSignedIn(person) || !chance(slot, 40, 50)) {
    return [];
  }
  const granted = chance(slot, 41, 70);
  const added = addedDaysAgo(person);
  if (hasLeft(person)) {
    return [{ granted, daysAgo: added - 1 - pick(slot, 43, 4) }];
  }
  const first = { granted, daysAgo: 1 + pick(slot, 43, added - 1) };
  const changedMind = first.daysAgo >= 2 && chance(slot, 42, 25);
  const second = { granted: !granted, daysAgo: Math.floor(first.daysAgo / 2) };
  return changedMind ? [first, second] : [first];
}

// Late in the morning, so it is after the person was added even when that was the day before.
const momentOf = (slot: number, answer: Answer, today: Date): Date =>
  daysBefore(today, answer.daysAgo, 10 * 60 + pick(slot, 45, 300));

function* answers(people: number) {
  for (let person = 0; person < people; person += 1) {
    for (let source = 0; source < SOURCES; source += 1) {
      const given = answersOf(person, source);
      if (given.length > 0) {
        yield { person, source, slot: person * SOURCES + source, given };
      }
    }
  }
}

/** Every answer ever given, as the history keeps it. The learner gave each one themself. */
export function* consentAnswers({ people, today }: SampleOptions): Generator<NewEvent> {
  for (const { person, source, slot, given } of answers(people)) {
    for (const [nth, answer] of given.entries()) {
      yield {
        id: sampleId('consent', slot * 2 + nth),
        organisationId: SAMPLE_ORGANISATION_ID,
        userId: sampleId('person', person),
        source: CONTEXT_SOURCES[source],
        granted: answer.granted,
        noticeVersion: NOTICE,
        recordedAt: momentOf(slot, answer, today),
      };
    }
  }
}

/** The current answer: the last one given, with the moment it was given. */
export function* currentConsents({ people, today }: SampleOptions): Generator<NewConsent> {
  for (const { person, source, slot, given } of answers(people)) {
    const last = given[given.length - 1];
    yield {
      organisationId: SAMPLE_ORGANISATION_ID,
      userId: sampleId('person', person),
      source: CONTEXT_SOURCES[source],
      granted: last.granted,
      updatedAt: momentOf(slot, last, today),
    };
  }
}
