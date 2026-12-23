export * from './vocabulary.js';
export { readCmi5CourseStructure } from './course/read.js';
export type {
  Cmi5Au,
  Cmi5AuLocation,
  Cmi5Block,
  Cmi5Course,
  Cmi5CourseErrorCode,
  Cmi5CourseProblem,
  Cmi5CourseResult,
  Cmi5CourseWarningCode,
  Cmi5LangString,
  Cmi5Node,
  Cmi5Objective,
  ReadCmi5CourseOptions,
} from './course/types.js';

export { cmi5ActivityId } from './launch/activity-ids.js';
export type { Cmi5ActivityIdInput, Cmi5ObjectKind } from './launch/activity-ids.js';
export { checkCmi5Actor, sameCmi5Actor } from './launch/actor.js';
export type { Cmi5Actor } from './launch/actor.js';
export { buildCmi5LaunchUrl } from './launch/launch-url.js';
export type { Cmi5LaunchUrlInput } from './launch/launch-url.js';
export { buildCmi5LaunchData } from './launch/launch-data.js';
export type {
  Cmi5ContextTemplate,
  Cmi5EntitlementKey,
  Cmi5LaunchData,
  Cmi5LaunchDataDocument,
  Cmi5LaunchDataInput,
} from './launch/launch-data.js';
export { cmi5FetchGrantId, issueCmi5FetchGrant, redeemCmi5FetchGrant } from './launch/fetch.js';
export type {
  Cmi5FetchAnswer,
  Cmi5FetchBody,
  Cmi5FetchGrant,
  IssueCmi5FetchGrantInput,
  RedeemCmi5FetchGrantOptions,
} from './launch/fetch.js';
export type { RandomSource } from './launch/crypto.js';
export { authorizeCmi5Request, cmi5AuthorizationGrantId } from './launch/authorize.js';
export type {
  AuthorizeCmi5RequestOptions,
  Cmi5Authorization,
  Cmi5AuthorizationRefusal,
} from './launch/authorize.js';
export { checkCmi5DocumentAccess } from './launch/documents.js';
export type {
  Cmi5DocumentAccess,
  Cmi5DocumentRefusal,
  Cmi5DocumentRequest,
  Cmi5DocumentScope,
} from './launch/documents.js';
export {
  checkCmi5LearnerPreferences,
  defaultCmi5LearnerPreferences,
} from './launch/learner-preferences.js';
export type {
  Cmi5AudioPreference,
  Cmi5LearnerPreferencesDocument,
  Cmi5LearnerPreferencesResult,
} from './launch/learner-preferences.js';

export { startCmi5Registration, launchCmi5Au } from './rules/registration.js';
export type { StartCmi5RegistrationInput } from './rules/registration.js';
export { abandonCmi5Session, cmi5SessionIdle, cmi5SessionOpen } from './rules/session.js';
export { checkCmi5Statements, classifyCmi5Statement } from './rules/check.js';
export type { CheckCmi5StatementsOptions, Cmi5StatementsCheck } from './rules/check.js';
export type { RuleOptions as Cmi5RuleOptions } from './rules/statement.js';
export { CMI5_WAIVE_REASONS, waiveCmi5Au } from './rules/waive.js';
export { cmi5AuSatisfied, evaluateCmi5Satisfaction } from './rules/satisfaction.js';
export type { Cmi5Satisfaction } from './rules/satisfaction.js';
export { summariseCmi5Au } from './rules/summary.js';
export type { Cmi5Outcome } from './rules/summary.js';
export type {
  Cmi5AuRecord,
  Cmi5Clock,
  Cmi5LmsResult,
  Cmi5Registration,
  Cmi5RuleCode,
  Cmi5RuleProblem,
  Cmi5Score,
  Cmi5Session,
  Cmi5SessionPhase,
  Cmi5StatementKind,
} from './rules/types.js';
