import { type LogEntry } from '../http/request-context.js';

type Env = Record<string, string | undefined>;

// Off unless asked for: an air-gapped install must not open a door to outside assistants by
// default, and a typo must not open it either.
export const mcpEnabled = (env: Env): boolean => env.MCP_ENABLED === 'true';

// Assistants name the connector after this. Without it they make a name out of the address.
// "LMS" sets it apart from the organisation's other connectors.
export function connectorName(env: Env): string {
  const name = env.LMS_NAME?.trim() || 'Open LMS';
  return /\bLMS$/i.test(name) ? name : `${name} LMS`;
}

/** The one start-up line that says whether /mcp is served. */
export const mcpSwitchLine = (enabled: boolean): LogEntry => ({
  level: 'info',
  msg: enabled ? 'mcp endpoint on at /mcp' : 'mcp endpoint off',
  mcpEnabled: enabled,
});

/** The browser origins /mcp answers. Empty refuses every request that carries an Origin. */
export const mcpAllowedOrigins = (env: Env): string[] =>
  (env.MCP_ALLOWED_ORIGINS ?? '')
    .split(',')
    .map((origin) => origin.trim())
    .filter((origin) => origin !== '');
