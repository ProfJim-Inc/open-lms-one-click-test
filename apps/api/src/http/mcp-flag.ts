import { CourseParams } from '@open-lms/contracts';

/** Offers a read route to AI assistants as an MCP tool, called as the signed-in person. */
export interface McpFlag {
  /** What the assistant calls it: lower case, digits and `_`, 3 to 64 characters. */
  name: string;
  /** What the assistant reads to decide when to call it, written for the learner's benefit. */
  description: string;
  /** Optional projection of the route's validated response. */
  select?: (body: unknown) => unknown;
}

interface Flagged {
  method: string;
  path: string;
  access: unknown;
  mcp?: McpFlag | McpFlag[];
  params?: unknown;
  query?: unknown;
  send?: unknown;
}

const TOOL_NAME = /^[a-z][a-z0-9_]{2,63}$/;
const PATH_PARAM = /:\w+/;

function isOwnCourseRead(route: Flagged): boolean {
  return (
    route.path === '/me/courses/:courseId' &&
    route.params === CourseParams &&
    route.access === 'signed-in' &&
    !route.query
  );
}

// Thrown while routes are declared, so a wrong flag stops the app before it serves anything.
// Tools only read: a write reached from an assistant's chat needs its own design first.
export function checkMcpFlag(route: Flagged, declared: readonly Flagged[]): McpFlag[] {
  const { mcp } = route;
  if (!mcp) {
    return [];
  }
  const where = `${route.method.toUpperCase()} ${route.path}`;
  if (route.method !== 'get') {
    throw new Error(`${where}: only GET routes can be MCP tools`);
  }
  if (route.access === 'public') {
    throw new Error(`${where}: an MCP tool needs sign-in, so it cannot be public`);
  }
  if (PATH_PARAM.test(route.path) && !isOwnCourseRead(route)) {
    throw new Error(`${where}: unsupported MCP path param`);
  }
  if (route.send) {
    throw new Error(`${where}: an MCP tool answers with JSON only`);
  }
  const taken = new Set(declared.flatMap((r) => r.mcp ?? []).map((tool) => tool.name));
  const flags = Array.isArray(mcp) ? mcp : [mcp];
  for (const flag of flags) {
    checkName(flag, where, taken);
    taken.add(flag.name);
  }
  return flags;
}

function checkName(mcp: McpFlag, where: string, taken: Set<string>): void {
  if (!TOOL_NAME.test(mcp.name)) {
    throw new Error(`${where}: the tool name ${JSON.stringify(mcp.name)} must match ${TOOL_NAME}`);
  }
  if (taken.has(mcp.name)) {
    throw new Error(`${where}: the tool name ${mcp.name} is already used`);
  }
}
