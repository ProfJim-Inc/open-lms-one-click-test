import { boundaryConfigs } from './boundaries.mjs';
import { cycleRules } from './cycles.mjs';
import { sizeRules, testSizeExemptions } from './size.mjs';
import { sonarRules, testSonarExemptions } from './sonar.mjs';
import { styleRules } from './style.mjs';

export { TEST_FILES } from './files.mjs';
export { SIZE_LIMITS } from './size.mjs';

export const standards = [
  sizeRules,
  styleRules,
  sonarRules,
  cycleRules,
  ...boundaryConfigs,
  testSizeExemptions,
  testSonarExemptions,
];
