/** The assistants a learner can connect. The API accepts these client IDs only. */
export const ASSISTANT_CLIENTS = {
  claude: { name: 'Claude', clientId: 'lms-claude' },
  chatgpt: { name: 'ChatGPT', clientId: 'lms-chatgpt' },
} as const;
