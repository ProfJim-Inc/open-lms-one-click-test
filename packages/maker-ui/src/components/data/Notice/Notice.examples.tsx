import type { MakerExampleSet } from '../../../examples/types';
import { Button } from '../../actions/Button';
import { Notice } from './Notice';
import { AlertIcon, InboxIcon } from '../../../icons';

export const noticeExamples: MakerExampleSet = {
  group: 'Data',
  component: 'Notice',
  examples: [
    {
      title: 'Warning',
      render: () => (
        <Notice tone="warning" icon={<AlertIcon />}>
          <b>The coach flagged a worrying remark.</b> Read the transcript, then contact the
          school&apos;s safeguarding lead if needed.
        </Notice>
      ),
    },
    {
      title: 'Info with an action',
      render: () => (
        <Notice
          icon={<InboxIcon />}
          action={
            <Button variant="secondary" size="sm">
              Show them
            </Button>
          }
        >
          3 sessions need review.
        </Notice>
      ),
    },
    {
      title: 'Neutral',
      render: () => <Notice tone="neutral">Transcripts are kept for 180 days.</Notice>,
    },
  ],
};
