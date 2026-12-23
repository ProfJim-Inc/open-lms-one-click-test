import { act, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { auditExampleSet } from '../../../../test/examples';
import { renderMaker } from '../../../../test/render';
import { Tooltip } from '../../../overlays/Tooltip';
import { TruncatedText } from '../TruncatedText';
import { truncatedTextExamples } from '../TruncatedText.examples';
import { useTextOverflow } from '../useTextOverflow';

/** jsdom has no layout: give every span a width and a content width. */
function stubWidths(scrollWidth: number, clientWidth: number) {
  vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockReturnValue(scrollWidth);
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(clientWidth);
}

function Labelled({ text }: { text: string }) {
  const { ref, overflowing } = useTextOverflow(text);
  return (
    <Tooltip title={text} disabled={!overflowing} delay={0}>
      <button type="button" data-overflowing={overflowing}>
        <TruncatedText ref={ref}>{text}</TruncatedText>
      </button>
    </Tooltip>
  );
}

afterEach(() => vi.restoreAllMocks());

describe('TruncatedText', () => {
  it('keeps the full text in the DOM, so the control is named by it', () => {
    renderMaker(<Labelled text="Session summaries" />);
    expect(screen.getByRole('button', { name: 'Session summaries' })).toBeInTheDocument();
  });

  it('shows a tooltip on focus only when the text is cut', async () => {
    stubWidths(300, 120);
    renderMaker(<Labelled text="A very long folder name" />);
    expect(screen.getByRole('button')).toHaveAttribute('data-overflowing', 'true');
    await userEvent.tab();
    expect(await screen.findByRole('tooltip')).toHaveTextContent('A very long folder name');
  });

  it('shows no tooltip when the text fits', async () => {
    stubWidths(80, 120);
    renderMaker(<Labelled text="Short" />);
    await userEvent.tab();
    await act(async () => {});
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
    expect(screen.getByRole('button')).toHaveAttribute('data-overflowing', 'false');
  });

  it('measures again when it resizes', () => {
    let resize: () => void = () => {};
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(callback: () => void) {
          resize = callback;
        }
        observe() {}
        disconnect() {}
      },
    );
    stubWidths(80, 120);
    renderMaker(<Labelled text="Grows" />);
    stubWidths(300, 120);
    act(() => resize());
    expect(screen.getByRole('button')).toHaveAttribute('data-overflowing', 'true');
    vi.unstubAllGlobals();
  });

  it('has no serious axe violations in its examples', async () => {
    expect(await auditExampleSet(truncatedTextExamples)).toEqual([]);
  });
});
