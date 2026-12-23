export type LevelEnv = Partial<Record<'LOG_LEVEL' | 'NODE_ENV', string>>;

export function resolveLevel(env: LevelEnv): string {
  if (env.LOG_LEVEL) {
    return env.LOG_LEVEL;
  }
  return env.NODE_ENV === 'development' ? 'debug' : 'info';
}
