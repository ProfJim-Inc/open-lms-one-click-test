// The outside tools routes of the mock API, with the same paths, permission and statuses as the
// real ones. Each access token has its own tools. It calls no address.
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { LtiTool, LtiToolChange, LtiToolInput } from '@open-lms/contracts';
import { failure, withId, type Answer } from './answers.ts';
import { permissionsNow, personaFailure, readJson, send, whoCalls } from './people.ts';

const PLATFORM = {
  issuer: 'https://learn.example.org',
  authenticationUrl: 'https://learn.example.org/lti/auth',
  tokenUrl: 'https://learn.example.org/lti/token',
  jwksUrl: 'https://learn.example.org/lti/jwks',
};
/** A course opens this one, so it cannot be removed. */
const USED_TOOL_ID = '3f0a6f52-8a43-4c1c-9d0f-5d8c1b0f7a11';
const CHOICES_PATH = '/lti-tools';
const TOOL_PATH = /^\/admin\/lti\/tools(?:\/([^/]+))?(\/test)?$/;

const states = new Map<string, LtiTool[]>();

function made(input: LtiToolInput, id: string = crypto.randomUUID()): LtiTool {
  const now = new Date().toISOString();
  const { key } = input;
  return {
    ...input,
    id,
    // As the real one does, this gives back the parts of a pasted key and not its text.
    key: key.kind === 'jwks_url' ? key : { kind: key.kind, key: { kty: 'RSA' } },
    platform: { ...PLATFORM, clientId: crypto.randomUUID(), deploymentId: crypto.randomUUID() },
    createdAt: now,
    updatedAt: now,
  };
}

const seed = (): LtiTool[] => [
  made(
    {
      name: 'Practice coach',
      loginUrl: 'https://coach.example.org/lti/login',
      redirectUris: ['https://coach.example.org/lti/launch'],
      targetLinkUri: 'https://coach.example.org/lti/launch',
      key: { kind: 'jwks_url', url: 'https://coach.example.org/lti/jwks' },
      custom: {},
      allowedFields: ['name'],
    },
    USED_TOOL_ID,
  ),
];

function toolsOf(token: string): LtiTool[] {
  const tools = states.get(token) ?? seed();
  states.set(token, tools);
  return tools;
}

const isPlain = ({ loginUrl, targetLinkUri }: LtiToolChange): boolean =>
  [loginUrl, targetLinkUri].some((url) => url?.startsWith('http:'));
const plainRefused = (): Answer =>
  failure('validation_failed', [{ path: 'loginUrl', message: 'Use an https address' }]);

function onList(tools: LtiTool[], method: string, body: LtiToolInput): Answer {
  if (method === 'GET') {
    return { status: 200, body: { items: tools, sharesPersonData: true } };
  }
  if (isPlain(body)) {
    return plainRefused();
  }
  const tool = made(body);
  tools.push(tool);
  return { status: 201, body: tool };
}

function onOne(tools: LtiTool[], tool: LtiTool, method: string, body: LtiToolChange): Answer {
  if (method === 'DELETE') {
    if (tool.id === USED_TOOL_ID) {
      return failure('conflict');
    }
    tools.splice(tools.indexOf(tool), 1);
    return { status: 204, body: undefined };
  }
  if (isPlain(body)) {
    return plainRefused();
  }
  const { key: _key, ...rest } = body;
  Object.assign(tool, rest);
  return { status: 200, body: tool };
}

/** The tools a course author can choose from: only their names. */
function choices(token: string): Answer {
  if (!permissionsNow(token).includes('courses.manage')) {
    return failure('forbidden');
  }
  const items = toolsOf(token).map(({ id, name }) => ({ id, name }));
  return { status: 200, body: { items } };
}

async function answer(req: IncomingMessage, url: URL): Promise<Answer> {
  const caller = whoCalls(req);
  if ('status' in caller) {
    return personaFailure(caller);
  }
  if (url.pathname === CHOICES_PATH) {
    return choices(caller.token);
  }
  if (!permissionsNow(caller.token).includes('platform.manage')) {
    return failure('forbidden');
  }
  const [, id, test] = TOOL_PATH.exec(url.pathname) ?? [];
  const method = req.method ?? 'GET';
  const hasBody = method === 'PATCH' || (method === 'POST' && !test);
  const body = hasBody ? await readJson(req) : {};
  const tools = toolsOf(caller.token);
  if (id === undefined) {
    return onList(tools, method, body as LtiToolInput);
  }
  return withId([id], (toolId) => {
    const tool = tools.find((one) => one.id === toolId);
    if (!tool) {
      return failure('not_found');
    }
    return test
      ? { status: 200, body: { login: 'answers', key: 'usable' } }
      : onOne(tools, tool, method, body as LtiToolChange);
  });
}

export const isLtiToolsPath = (pathname: string): boolean =>
  pathname === CHOICES_PATH || TOOL_PATH.test(pathname);

export async function answerLtiTools(
  req: IncomingMessage,
  res: ServerResponse,
  url: URL,
): Promise<void> {
  send(res, await answer(req, url));
}
