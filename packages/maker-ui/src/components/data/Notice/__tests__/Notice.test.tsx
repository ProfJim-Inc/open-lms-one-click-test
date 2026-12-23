import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { auditExampleSet } from '../../../../test/examples';
import { renderMaker } from '../../../../test/render';
import { Button } from '../../../actions/Button';
import { Notice } from '../Notice';
import { noticeExamples } from '../Notice.examples';
import { AlertIcon } from '../../../../icons';

describe('Notice', () => {
  it('shows the message with a decorative icon, in its tone', () => {
    const { container } = renderMaker(
      <Notice tone="warning" icon={<AlertIcon />}>
        <b>Flagged.</b> Read the transcript.
      </Notice>,
    );
    expect(screen.getByText('Flagged.')).toBeInTheDocument();
    expect(container.querySelector('[data-tone="warning"]')).not.toBeNull();
    expect(container.querySelector('[aria-hidden="true"] svg')).not.toBeNull();
  });

  it('defaults to info and renders the action slot', () => {
    const { container } = renderMaker(
      <Notice action={<Button size="sm">Show them</Button>}>3 sessions need review.</Notice>,
    );
    expect(container.querySelector('[data-tone="info"]')).not.toBeNull();
    expect(screen.getByRole('button', { name: 'Show them' })).toBeInTheDocument();
  });

  it('puts the action under the text when there is no room beside it', () => {
    const { container } = renderMaker(
      <Notice action={<Button size="sm">Show them</Button>}>3 sessions need review.</Notice>,
    );
    const root = container.querySelector('[data-tone="info"]') as HTMLElement;
    expect(getComputedStyle(root).flexWrap).toBe('wrap');
    expect(getComputedStyle(screen.getByText('3 sessions need review.')).flexBasis).toBe('200px');
  });

  it('has accessible examples', async () => {
    expect(await auditExampleSet(noticeExamples)).toEqual([]);
  });
});
