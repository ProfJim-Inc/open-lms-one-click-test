export { formatDuration, parseDuration } from './formats/duration.js';
export { isUuid } from './formats/identifiers.js';
export { isIri, isWebUrl } from './formats/iri.js';
export { isLanguageTag } from './formats/language-tag.js';
export { formatTimestamp, parseTimestamp } from './formats/timestamp.js';
export type { ParsedTimestamp } from './formats/timestamp.js';

export { validateXapiStatement, validateXapiStatements } from './statement/validate.js';
export type {
  StatementValidation,
  StatementsValidation,
  ValidateStatementOptions,
} from './statement/validate.js';
export type { XapiProblem, XapiProblemCode, XapiVersion } from './statement/problems.js';
export { isVoidingStatement, voidedStatementId, voidingAppliesTo } from './statement/voiding.js';
export { SIGNATURE_USAGE } from './statement/parts.js';
export type {
  Account,
  Activity,
  ActivityDefinition,
  Actor,
  Agent,
  Attachment,
  Context,
  ContextActivities,
  ContextAgent,
  ContextGroup,
  Extensions,
  Group,
  InteractionComponent,
  InteractionType,
  InverseFunctionalIdentifier,
  LanguageMap,
  Result,
  Score,
  Statement,
  StatementObject,
  StatementRef,
  SubStatement,
  Verb,
} from './statement/types.js';

export const VERBS = {
  completed: 'http://adlnet.gov/expapi/verbs/completed',
  passed: 'http://adlnet.gov/expapi/verbs/passed',
  failed: 'http://adlnet.gov/expapi/verbs/failed',
  experienced: 'http://adlnet.gov/expapi/verbs/experienced',
  voided: 'http://adlnet.gov/expapi/verbs/voided',
} as const;
