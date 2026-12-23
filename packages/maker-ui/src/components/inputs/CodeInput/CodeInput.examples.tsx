import type { MakerExampleSet } from '../../../examples/types';
import { CodeInput } from './CodeInput';

const card = { maxWidth: 352 } as const;

export const codeInputExamples: MakerExampleSet = {
  group: 'Inputs',
  component: 'CodeInput',
  examples: [
    {
      title: 'Empty',
      render: () => (
        <div style={card}>
          <CodeInput label="Sign-in code" hint="Check your email for a 6-digit code." />
        </div>
      ),
    },
    {
      title: 'Partly filled',
      render: () => (
        <div style={card}>
          <CodeInput label="Sign-in code" defaultValue="482" />
        </div>
      ),
    },
    {
      title: 'Error',
      render: () => (
        <div style={card}>
          <CodeInput
            label="Sign-in code"
            defaultValue="482913"
            error="That code is not right. Try again."
          />
        </div>
      ),
    },
    {
      title: 'Locked',
      render: () => (
        <div style={card}>
          <CodeInput label="Sign-in code" defaultValue="482913" locked hint="Checking code…" />
        </div>
      ),
    },
    {
      title: 'Four boxes',
      render: () => (
        <div style={{ maxWidth: 232 }}>
          <CodeInput label="PIN" length={4} />
        </div>
      ),
    },
  ],
};
