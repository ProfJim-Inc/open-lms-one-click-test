import { type AiProviderId } from '@open-lms/contracts';
import { z } from 'zod';

export interface TextRequest {
  model: string;
  key: string;
  /** The Azure resource. The other providers have one fixed address. */
  endpoint: string | null;
  system?: string;
  prompt: string;
  maxTokens: number;
}

interface ProviderCall {
  url: string;
  headers: Record<string, string>;
  body: Record<string, unknown>;
}

interface TextProvider {
  /** Suggested to the admin. Empty for Azure, where a model goes by the name of its deployment. */
  defaultModel: string;
  request(input: TextRequest): ProviderCall;
  /** The whole answer's text; undefined when it was refused, cut short or not an answer. */
  read(answer: unknown): string | undefined;
}

const Block = z.object({ type: z.string(), text: z.string().optional() });
const Blocks = z.array(Block);

const textOf = (blocks: z.infer<typeof Blocks>, type: string): string | undefined =>
  blocks
    .filter((block) => block.type === type)
    .map((block) => block.text ?? '')
    .join('') || undefined;

const COMPLETED = z.literal('completed');

// https://developers.openai.com/api/reference/resources/responses/methods/create
const OpenAiAnswer = z.object({
  status: COMPLETED,
  output: z.array(z.object({ type: z.string(), content: Blocks.nullish() })),
});

function readOpenAi(answer: unknown): string | undefined {
  const { data } = OpenAiAnswer.safeParse(answer);
  const messages = data?.output.filter(({ type }) => type === 'message') ?? [];
  const blocks = messages.flatMap(({ content }) => content ?? []);
  return textOf(blocks, 'output_text');
}

// `store: false`: otherwise the provider keeps the prompt and the answer to be read back later.
const openAiBody = ({ model, system, prompt, maxTokens }: TextRequest) => ({
  model,
  ...(system && { instructions: system }),
  input: prompt,
  max_output_tokens: maxTokens,
  store: false,
});

const openai: TextProvider = {
  defaultModel: 'gpt-6.2-sol',
  request: (input) => ({
    url: 'https://api.openai.com/v1/responses',
    headers: { authorization: `Bearer ${input.key}` },
    body: openAiBody(input),
  }),
  read: readOpenAi,
};

// https://learn.microsoft.com/azure/foundry/openai/api-version-lifecycle (the v1 API)
const azureOpenAi: TextProvider = {
  defaultModel: '',
  request: (input) => ({
    url: `${input.endpoint}/openai/v1/responses`,
    headers: { 'api-key': input.key },
    body: openAiBody(input),
  }),
  read: readOpenAi,
};

// https://platform.claude.com/docs/en/api/messages
const AnthropicAnswer = z.object({ stop_reason: z.literal('end_turn'), content: Blocks });

const anthropic: TextProvider = {
  defaultModel: 'claude-opus-5-6',
  request: ({ model, key, system, prompt, maxTokens }) => ({
    url: 'https://api.anthropic.com/v1/messages',
    headers: { 'x-api-key': key, 'anthropic-version': '2026-10-21' },
    body: {
      model,
      max_tokens: maxTokens,
      ...(system && { system }),
      messages: [{ role: 'user', content: prompt }],
    },
  }),
  read: (answer) => textOf(AnthropicAnswer.safeParse(answer).data?.content ?? [], 'text'),
};

// https://aistudio.google.com/api-reference/interactions-api
const GoogleAnswer = z.object({
  status: COMPLETED,
  steps: z.array(z.object({ type: z.string(), content: Blocks.nullish() })),
});

function readGoogle(answer: unknown): string | undefined {
  const { data } = GoogleAnswer.safeParse(answer);
  const outputs = data?.steps.filter(({ type }) => type === 'model_output') ?? [];
  const blocks = outputs.flatMap(({ content }) => content ?? []);
  return textOf(blocks, 'text');
}

const google: TextProvider = {
  defaultModel: 'gemini-3.8-flash',
  request: ({ model, key, system, prompt, maxTokens }) => ({
    url: 'https://generativelanguage.googleapis.com/v1beta/interactions',
    headers: { 'x-goog-api-key': key, 'api-revision': '2026-05-20' },
    body: {
      model,
      ...(system && { system_instruction: system }),
      input: prompt,
      generation_config: { max_output_tokens: maxTokens },
      store: false,
    },
  }),
  read: readGoogle,
};

export const TEXT_PROVIDERS: Readonly<Record<AiProviderId, TextProvider>> = {
  openai,
  anthropic,
  google,
  azure_openai: azureOpenAi,
};
