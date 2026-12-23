// How much of each value is kept. The standard names a smallest permitted maximum (SPM) for
// each: the least an LMS must keep. Text over its limit is cut, the call still succeeds, and
// GetDiagnostic says so (RTE 3.1.7.6.7, REQ_7.15).

export const TEXT = {
  location: 1000,
  suspendData: 64_000,
  launchData: 4000,
  comment: 4000,
  commentLocation: 250,
  description: 250,
  longIdentifier: 4000,
  shortIdentifier: 250,
  fillIn: 250,
  longFillIn: 4000,
  other: 4000,
  performanceAnswer: 250,
  language: 250,
} as const;

/** Items kept in one response: the SPM of each list (RTE 4.2.9.1 and 4.2.9.2). */
export const ITEMS = {
  choice: 36,
  fillIn: 10,
  matching: 36,
  performancePattern: 125,
  performanceResponse: 250,
  sequencing: 36,
} as const;

// Records are kept up to four times the SPM, because real content sometimes records more than
// the SPM and loses nothing by it. Past that the set is refused with 351, so that content
// cannot make the stored state grow without end.
const HEADROOM = 4;

export const RECORDS = {
  objectives: 100 * HEADROOM,
  interactions: 250 * HEADROOM,
  commentsFromLearner: 250 * HEADROOM,
  interactionObjectives: 10 * HEADROOM,
  correctResponses: 10 * HEADROOM,
} as const;
