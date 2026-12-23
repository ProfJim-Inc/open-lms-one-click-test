import {
  type jobRoles as jobRolesTable,
  type learnerProfiles,
  type learnerSkillLevels,
  type roleSkillTargets,
  type skills as skillsTable,
} from '../schema.js';
import { chance, daysBefore, pick, type SampleOptions } from './context.js';
import { SAMPLE_ORGANISATION_ID, sampleId } from './ids.js';
import { hasSignedIn } from './people.js';

type NewSkill = typeof skillsTable.$inferInsert;
type NewJobRole = typeof jobRolesTable.$inferInsert;
type NewTarget = typeof roleSkillTargets.$inferInsert;
type NewProfile = typeof learnerProfiles.$inferInsert;
type NewLevel = typeof learnerSkillLevels.$inferInsert;

const SKILLS: readonly (readonly [name: string, description: string | null])[] = [
  ['Customer conversations', 'Listening, asking and answering on the phone and in person.'],
  ['Product knowledge', 'What we sell and how it is used.'],
  ['Health and safety', 'Working without harm to yourself or others.'],
  ['Data protection', 'Handling personal data lawfully.'],
  ['Giving feedback', 'Saying what went well and what to change.'],
  ['Planning work', 'Breaking work down and keeping to a date.'],
  ['Writing clearly', null],
  ['Numbers and budgets', null],
  // In the vocabulary, with no target and no level yet.
  ['Negotiation', 'Reaching an agreement both sides can keep.'],
];
const LEVELLED_SKILLS = SKILLS.length - 1;

/** Job roles with the level each should reach in a skill, by the skill's place in the list. */
const JOB_ROLES: readonly (readonly [
  name: string,
  targets: readonly (readonly [number, number])[],
])[] = [
  [
    'Depot operative',
    [
      [2, 4],
      [5, 2],
    ],
  ],
  [
    'Customer adviser',
    [
      [0, 4],
      [1, 3],
      [3, 3],
    ],
  ],
  [
    'Team lead',
    [
      [4, 5],
      [5, 4],
      [0, 3],
      [7, 2],
    ],
  ],
  [
    'Designer',
    [
      [1, 4],
      [6, 3],
    ],
  ],
  [
    'Engineer',
    [
      [1, 3],
      [5, 3],
      [3, 1],
    ],
  ],
  [
    'Finance officer',
    [
      [7, 5],
      [3, 4],
      [6, 3],
    ],
  ],
  // Nobody holds it and it has no targets.
  ['Apprentice', []],
];
const HELD_JOB_ROLES = JOB_ROLES.length - 1;
const MANUAL = 'manual';
const LEVEL_SOURCES = ['assessment', 'coach', 'roleplay', MANUAL] as const;

const stamps = (today: Date, days: number) => {
  const createdAt = daysBefore(today, days);
  return { createdAt, updatedAt: createdAt };
};

export function* skills({ today }: SampleOptions): Generator<NewSkill> {
  for (const [index, [name, description]] of SKILLS.entries()) {
    const id = sampleId('skill', index);
    yield { id, organisationId: SAMPLE_ORGANISATION_ID, name, description, ...stamps(today, 150) };
  }
}

export function* jobRoles({ today }: SampleOptions): Generator<NewJobRole> {
  for (const [index, [name]] of JOB_ROLES.entries()) {
    // One came from the HR import, with its id there.
    const imported = index === 1;
    yield {
      id: sampleId('jobRole', index),
      organisationId: SAMPLE_ORGANISATION_ID,
      name,
      source: imported ? 'import' : 'manual',
      sourceId: imported ? 'job-210' : null,
      ...stamps(today, 150),
    };
  }
}

export function* targets({ today }: SampleOptions): Generator<NewTarget> {
  for (const [role, [, wanted]] of JOB_ROLES.entries()) {
    for (const [skill, targetLevel] of wanted) {
      yield {
        organisationId: SAMPLE_ORGANISATION_ID,
        jobRoleId: sampleId('jobRole', role),
        skillId: sampleId('skill', skill),
        targetLevel,
        ...stamps(today, 140),
      };
    }
  }
}

/** One person in six has no profile yet. */
const hasProfile = (person: number): boolean => person % 6 !== 5;

export function* profiles({ people, today }: SampleOptions): Generator<NewProfile> {
  for (let person = 0; person < people; person += 1) {
    if (hasProfile(person)) {
      // One profile in nine has no job role set.
      const jobRole = person % 9 === 4 ? null : pick(person, 30, HELD_JOB_ROLES);
      yield {
        userId: sampleId('person', person),
        organisationId: SAMPLE_ORGANISATION_ID,
        jobRoleId: jobRole === null ? null : sampleId('jobRole', jobRole),
        ...stamps(today, 20 + pick(person, 31, 10)),
      };
    }
  }
}

// A level can be in a skill the person's job role has no target for, and above or below a target.
export function* levels({ people, today }: SampleOptions): Generator<NewLevel> {
  for (let person = 0; person < people; person += 1) {
    for (let skill = 0; skill < LEVELLED_SKILLS; skill += 1) {
      const key = person * 16 + skill;
      if (hasProfile(person) && chance(key, 40, 35)) {
        yield {
          organisationId: SAMPLE_ORGANISATION_ID,
          userId: sampleId('person', person),
          skillId: sampleId('skill', skill),
          level: 1 + pick(key, 41, 5),
          // Only someone who has signed in can have been assessed; the rest were set by hand.
          source: hasSignedIn(person) ? LEVEL_SOURCES[pick(key, 42, LEVEL_SOURCES.length)] : MANUAL,
          updatedAt: daysBefore(today, 1 + pick(key, 43, 19)),
        };
      }
    }
  }
}
