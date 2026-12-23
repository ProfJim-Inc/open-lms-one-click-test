// Smoke tests gate every pull request, so their count sets PR CI time. Above this, add a journey.
export const SMOKE_CAP_PER_PROJECT = 20;

function addSuite(counts, suite) {
  for (const spec of suite.specs ?? []) {
    for (const { projectName } of spec.tests) {
      counts[projectName] = (counts[projectName] ?? 0) + 1;
    }
  }
  for (const child of suite.suites ?? []) {
    addSuite(counts, child);
  }
}

/** Tests per project in a `playwright test --list --reporter=json` report. */
export function countTestsByProject(report) {
  const counts = {};
  for (const suite of report.suites) {
    addSuite(counts, suite);
  }
  return counts;
}

/** One message per project over the cap; empty when every project is within it. */
export function findCapBreaches(counts, cap) {
  return Object.entries(counts)
    .filter(([, count]) => count > cap)
    .map(
      ([project, count]) =>
        `${project} has ${count} @smoke tests; the cap is ${cap}. Move a journey to specs/journeys/<feature>/.`,
    );
}
