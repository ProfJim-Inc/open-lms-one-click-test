import Typography from '@mui/material/Typography';
import type { JSX } from 'react';
import type { MakerExampleSet } from '../../examples/types';
import { makerTokens } from '../../theme/tokens';
import { Skeleton } from '../Skeleton/Skeleton';
import { ExampleLoading } from '../shared/ExampleLoading';
import { CountUp } from './CountUp';
import type { CountUpProps } from './CountUp.types';

/** A display-size figure skeleton: one rect at the display line height. */
function FigureSkeleton(): JSX.Element {
  const { fontSize, lineHeight } = makerTokens.typography.display;
  return <Skeleton width={160} height={Math.round(fontSize * lineHeight)} />;
}

/** A display-size count-up behind the loading pattern; it counts again when loading ends. */
function Figure(props: CountUpProps): JSX.Element {
  return (
    <ExampleLoading label="figure" fallback={<FigureSkeleton />}>
      <Typography variant="display" component="p" sx={{ m: 0 }}>
        <CountUp {...props} />
      </Typography>
    </ExampleLoading>
  );
}

export const countUpExamples: MakerExampleSet = {
  group: 'Motion',
  component: 'CountUp',
  examples: [
    { title: 'Integer, en-US', render: () => <Figure value={12845} locale="en-US" /> },
    { title: 'Decimal', render: () => <Figure value={18.5} locale="en-US" /> },
    {
      title: 'Percent, de-DE',
      render: () => <Figure value={0.734} locale="de-DE" format={{ style: 'percent' }} />,
    },
    {
      title: 'Compact, from 900',
      render: () => (
        <Figure value={48200} from={900} locale="en-US" format={{ notation: 'compact' }} />
      ),
    },
  ],
};
