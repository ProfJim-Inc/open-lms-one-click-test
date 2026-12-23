import { HealthResponse, ReadyResponse } from '@open-lms/contracts';
import { apiVersion } from '../about.js';
import { type Api } from '../http/route.js';
import { checkReadiness, type ReadinessChecks } from '../readiness.js';

export function registerStatusRoutes(
  api: Api,
  readiness?: ReadinessChecks,
  off: readonly string[] = [],
): void {
  /** Liveness: the process is up. */
  api.route({
    method: 'get',
    path: '/health',
    access: 'public',
    response: HealthResponse,
    handler: (): HealthResponse => ({ status: 'ok', version: apiVersion() }),
  });

  /** Readiness: the database and file store answer. `off` is shown, and never makes it unready. */
  api.route({
    method: 'get',
    path: '/ready',
    access: 'public',
    response: ReadyResponse,
    status: (report) => (report.ready ? 200 : 503),
    statuses: [200, 503],
    handler: () => (readiness ? checkReadiness(readiness, off) : { ready: false, checks: {} }),
  });
}
