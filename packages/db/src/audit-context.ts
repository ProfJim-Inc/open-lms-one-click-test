import { oneOf } from './audit-roles.js';
import { CONTEXT_FIELDS } from './schema.js';

export type ContextFieldName = (typeof CONTEXT_FIELDS)[number];
/** What an item may be told about a learner, now and before the change. An empty list is nothing. */
export type ContextPolicyChange = {
  allowedFields: ContextFieldName[];
  previousAllowedFields: ContextFieldName[];
};

const fields = (given: ContextFieldName[]): ContextFieldName[] =>
  given.map((field) => oneOf(CONTEXT_FIELDS, field, 'a learner field'));

export const contextPolicyChange = (given: ContextPolicyChange): ContextPolicyChange => ({
  allowedFields: fields(given.allowedFields),
  previousAllowedFields: fields(given.previousAllowedFields),
});
