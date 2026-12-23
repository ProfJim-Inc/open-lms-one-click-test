import type { LtiTool } from '@open-lms/contracts';
import {
  toOutsideTool,
  type OutsideTool,
} from '../app/admin/(shell)/settings/outside-tools/_state/tool';

export const TOOL_ID = '3f0a6f52-8a43-4c1c-9d0f-5d8c1b0f7a11';
export const PASTED_KEY = 'the-modulus-of-the-pasted-key';

/** "Practice coach", which publishes its key and is told nothing, changed by what a test passes. */
export function anLtiTool(changes: Partial<LtiTool> = {}): LtiTool {
  return {
    id: TOOL_ID,
    name: 'Practice coach',
    loginUrl: 'https://tool.example.org/login',
    redirectUris: ['https://tool.example.org/launch'],
    targetLinkUri: 'https://tool.example.org/launch',
    key: { kind: 'jwks_url', url: 'https://tool.example.org/jwks' },
    custom: {},
    allowedFields: [],
    platform: {
      issuer: 'https://lms.example.org',
      clientId: '1c5d7b1e-6c0e-4c7e-8f51-0b6a1f0f2b21',
      deploymentId: '2d6e8c2f-7d1f-4d8f-9a62-1c7b2a1a3c32',
      authenticationUrl: 'https://lms.example.org/lti/auth',
      tokenUrl: 'https://lms.example.org/lti/token',
      jwksUrl: 'https://lms.example.org/lti/jwks',
    },
    createdAt: '2026-12-01T09:00:00.000Z',
    updatedAt: '2026-12-01T09:00:00.000Z',
    ...changes,
  };
}

/** The same tool with a pasted key. */
export const aPastedTool = (): LtiTool =>
  anLtiTool({ key: { kind: 'public_key', key: { kty: 'RSA', n: PASTED_KEY, e: 'AQAB' } } });

export const aTool = (changes: Partial<OutsideTool> = {}): OutsideTool => ({
  ...toOutsideTool(anLtiTool()),
  ...changes,
});
