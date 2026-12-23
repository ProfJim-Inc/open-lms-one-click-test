import { type Database } from '@open-lms/db';
import { type Api } from '../http/route.js';
import { type LtiContext } from '../lti/context.js';
import { type ScormContent } from '../scorm/launch.js';
import { registerCmi5PackageRoutes } from './cmi5-packages.js';
import { registerCourseModuleRoutes } from './course-modules.js';
import { registerCourseRoutes } from './courses.js';
import { registerEnrolmentRuleRoutes } from './enrolment-rules.js';
import { registerEnrolmentRoutes } from './enrolments.js';
import { registerLearningPathRoutes } from './learning-paths.js';
import { registerLearningRoutes } from './learning.js';
import { registerMyPathRoutes } from './my-paths.js';
import { registerPathAssignmentRoutes } from './path-assignments.js';
import { registerPathReportRoutes } from './path-reports.js';
import { registerProgressReportRoutes } from './progress-report.js';
import { registerProgressSummaryRoutes } from './progress-summary.js';
import { registerScormPackageRoutes } from './scorm-packages.js';

/** Courses, enrolments, learning, progress and learning paths. */
export function registerContentRoutes(
  api: Api,
  db: () => Database,
  lti: () => LtiContext,
  scorm?: ScormContent,
): void {
  registerCourseRoutes(api, db, lti);
  registerCourseModuleRoutes(api, db);
  registerEnrolmentRoutes(api, db);
  registerScormPackageRoutes(api, db, scorm?.store);
  registerCmi5PackageRoutes(api, db, scorm?.store);
  registerLearningRoutes(api, db, lti, scorm);
  registerProgressReportRoutes(api, db);
  registerProgressSummaryRoutes(api, db);
  registerEnrolmentRuleRoutes(api, db);
  registerLearningPathRoutes(api, db);
  registerPathAssignmentRoutes(api, db);
  registerMyPathRoutes(api, db);
  registerPathReportRoutes(api, db);
}
