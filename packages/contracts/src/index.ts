import { z } from 'zod';

export * from './access.js';
export * from './mcp-settings.js';
export * from './api.js';
export * from './courses/index.js';
export * from './audit.js';
export * from './ai-coach.js';
export * from './brand.js';
export * from './group-role-mappings.js';
export * from './connectors.js';
export * from './ai-provider.js';
export * from './groups.js';
export * from './lti.js';
export * from './people.js';
export * from './people-import.js';
export * from './invites.js';
export * from './library.js';
export * from './org-unit-order.js';
export * from './org-units.js';
export * from './overview.js';
export * from './analytics.js';
export * from './enrolment-rules.js';
export * from './learning-paths/index.js';
export * from './scim-tokens.js';
export * from './setup.js';

export const HealthResponse = z.object({
  status: z.literal('ok'),
  version: z.string(),
});
export type HealthResponse = z.infer<typeof HealthResponse>;

export const ReadyResponse = z.object({
  ready: z.boolean(),
  checks: z.record(z.string(), z.boolean()),
});
export type ReadyResponse = z.infer<typeof ReadyResponse>;

export const CourseSummary = z.object({
  id: z.uuid(),
  title: z.string().min(1),
  published: z.boolean(),
});
export type CourseSummary = z.infer<typeof CourseSummary>;

export * from './learner/index.js';
