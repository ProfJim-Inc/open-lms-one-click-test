import { type CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import { type ErrorBody } from '@open-lms/contracts';
import { failureFields, type ApiError } from '../errors.js';
import { toApiError } from '../http/error-handler.js';
import { requestIdOf } from '../http/request-context.js';
import { type RouteTool } from '../http/route.js';
import { type Caller } from './caller.js';
import { logToolCall } from './events.js';
import { sourcesOf } from './tools.js';

const asText = (value: unknown): CallToolResult['content'] => [
  { type: 'text', text: JSON.stringify(value) },
];

function errorBody(known: ApiError, requestId: string): ErrorBody {
  const { code, message, details } = known;
  return { error: { code, message, details, requestId } };
}

/**
 * Runs the tool's route as the caller, from sign-in to the response shape. A refusal or failure
 * comes back as a tool error in the API's error shape, so the assistant can tell the learner why.
 */
export async function callTool(
  tool: RouteTool,
  args: Record<string, unknown> | undefined,
  caller: Caller,
): Promise<CallToolResult> {
  const name = tool.mcp.name;
  try {
    const body = await tool.run(
      caller.req,
      caller.res,
      sourcesOf(tool.path, args),
      async () => caller.principal,
    );
    const answer = tool.mcp.select ? tool.mcp.select(body) : body;
    logToolCall(caller, { tool: name, status: 200 });
    return { content: asText(answer) };
  } catch (err) {
    const known = toApiError(err);
    logToolCall(caller, {
      tool: name,
      status: known.status,
      code: known.code,
      ...failureFields(known),
    });
    return { isError: true, content: asText(errorBody(known, requestIdOf(caller.res))) };
  }
}
