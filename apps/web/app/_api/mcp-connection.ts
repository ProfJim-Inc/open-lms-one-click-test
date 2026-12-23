import 'server-only';
import { z } from 'zod';
import { callApi, type ApiCallContext } from './call';

const provider = z.enum(['claude', 'chatgpt']);
const connection = z.discriminatedUnion('enabled', [
  z.object({ enabled: z.literal(false), url: z.null(), providers: z.tuple([]) }),
  z.object({
    enabled: z.literal(true),
    url: z.url({ protocol: /^https?$/ }),
    providers: z
      .array(provider)
      .min(1)
      .max(2)
      .refine((items) => new Set(items).size === items.length),
  }),
]);

export type EnabledConnection = Extract<z.infer<typeof connection>, { enabled: true }>;

export function readMcpConnection(context?: ApiCallContext) {
  return callApi({ method: 'GET', path: '/me/mcp-connection', shape: connection }, context);
}
