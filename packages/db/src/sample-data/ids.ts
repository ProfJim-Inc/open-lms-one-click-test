/** Every row the sample data writes has an id that starts with this, so it can be told apart. */
export const SAMPLE_ID_PREFIX = '5eed5eed-';

export const SAMPLE_ORGANISATION_ID = `${SAMPLE_ID_PREFIX}0000-4000-8000-000000000000`;
export const SAMPLE_ORGANISATION_NAME = 'Sample organisation';

const KINDS = {
  person: 1,
  unit: 2,
  role: 3,
  course: 4,
  enrolment: 5,
  skill: 6,
  jobRole: 7,
  consent: 8,
  group: 9,
  module: 10,
  item: 11,
} as const;

export type SampleKind = keyof typeof KINDS;

const hex = (value: number, width: number): string => value.toString(16).padStart(width, '0');

/** The id of the nth row of a kind: laid out as a version 4 UUID, and the same on every run. */
export function sampleId(kind: SampleKind, index: number): string {
  return `${SAMPLE_ID_PREFIX}${hex(KINDS[kind], 4)}-4000-8000-${hex(index, 12)}`;
}
