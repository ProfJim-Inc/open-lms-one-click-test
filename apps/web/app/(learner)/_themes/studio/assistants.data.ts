import { ASSISTANT_CLIENTS } from '../../../_mcp/assistants.data';

/**
 * What the setup guide says for each assistant. It finds its client ID itself, except where the
 * install's proxy does not send it to the API. The way out covers those.
 */
export const ASSISTANTS = {
  claude: {
    ...ASSISTANT_CLIENTS.claude,
    find: 'In Claude, select your LMS connector, or add a custom connector with this URL.',
    wayOut: 'Not connecting? Choose your own OAuth client and enter this client ID:',
  },
  chatgpt: {
    ...ASSISTANT_CLIENTS.chatgpt,
    find: 'In ChatGPT, select your LMS app, or add a custom app with this URL.',
    wayOut: 'Not connecting? Choose a predefined OAuth client and enter this client ID:',
  },
} as const;

export type Assistant = keyof typeof ASSISTANTS;

export const COPY_STEP = 'Copy the connection URL above.';
export const SECRET_NOTE = 'Then leave the secret empty.';
export const SIGN_IN_STEP = 'Sign in with your LMS account and allow access.';
