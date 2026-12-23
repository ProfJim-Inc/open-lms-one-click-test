import type { MakerExampleSet } from '../../../examples/types';
import { Tooltip } from '../../overlays/Tooltip';
import { TruncatedText } from './TruncatedText';
import { useTextOverflow } from './useTextOverflow';

const box = { display: 'flex', width: 180, padding: 8, border: '1px dashed currentColor' } as const;
const button = { all: 'unset', display: 'flex', minWidth: 0, flex: 1, cursor: 'pointer' } as const;

function Labelled({ text }: { text: string }) {
  const { ref, overflowing } = useTextOverflow(text);
  return (
    <div style={box}>
      <Tooltip title={text} disabled={!overflowing}>
        <button type="button" style={button}>
          <TruncatedText ref={ref}>{text}</TruncatedText>
        </button>
      </Tooltip>
    </div>
  );
}

export const truncatedTextExamples: MakerExampleSet = {
  group: 'Data',
  component: 'TruncatedText',
  examples: [
    { title: 'Fits: no tooltip', render: () => <Labelled text="Summaries" /> },
    {
      title: 'Cut: tooltip on hover and focus',
      render: () => <Labelled text="Session summaries for parents and teachers" />,
    },
  ],
};
