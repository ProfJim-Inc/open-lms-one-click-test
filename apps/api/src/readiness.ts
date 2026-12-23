export interface ReadinessChecks {
  database: () => Promise<boolean>;
  storage: () => Promise<boolean>;
}

export interface ReadinessReport {
  ready: boolean;
  checks: Record<string, boolean>;
}

/**
 * `off` names optional features that are set up but not working. Each is shown as a false check
 * so the fault can be seen, and none makes the API unready: it runs without them.
 */
export async function checkReadiness(
  checks: ReadinessChecks,
  off: readonly string[] = [],
): Promise<ReadinessReport> {
  const [database, storage] = await Promise.all([
    checks.database().catch(() => false),
    checks.storage().catch(() => false),
  ]);
  const optional = Object.fromEntries(off.map((name) => [name, false]));
  return { ready: database && storage, checks: { database, storage, ...optional } };
}

/** The S3 endpoint is up when it answers HTTP at all (an auth error still means it is running). */
export async function storageAnswers(endpoint: string, timeoutMs = 3000): Promise<boolean> {
  const res = await fetch(endpoint, { signal: AbortSignal.timeout(timeoutMs) });
  return res.status < 500;
}
