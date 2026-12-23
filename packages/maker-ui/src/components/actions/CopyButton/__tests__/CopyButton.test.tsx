import { act, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { auditExampleSet } from '../../../../test/examples';
import { renderMaker } from '../../../../test/render';
import { CopyButton } from '../CopyButton';
import { copyButtonExamples } from '../CopyButton.examples';
import { COPIED_MS } from '../useCopy';

const stubClipboard = (writeText: (text: string) => Promise<void>) =>
  Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });

afterEach(() => {
  vi.useRealTimers();
  Reflect.deleteProperty(document, 'execCommand');
});

describe('CopyButton', () => {
  it('copies the text read at click time and says Copied', async () => {
    const writeText = vi.fn(async () => undefined);
    stubClipboard(writeText);
    let draft = 'first';
    const onCopied = vi.fn();
    renderMaker(<CopyButton text={() => draft} label="Copy my text" onCopied={onCopied} />);
    draft = 'second';
    await userEvent.click(screen.getByRole('button', { name: 'Copy my text' }));
    expect(writeText).toHaveBeenCalledWith('second');
    expect(onCopied).toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Copied' })).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Copied');
  });

  it('goes back to its label after a moment', async () => {
    stubClipboard(async () => undefined);
    vi.useFakeTimers({ shouldAdvanceTime: true });
    renderMaker(<CopyButton text="x" label="Copy link" />);
    await userEvent.click(screen.getByRole('button', { name: 'Copy link' }));
    act(() => {
      vi.advanceTimersByTime(COPIED_MS);
    });
    expect(screen.getByRole('button', { name: 'Copy link' })).toBeInTheDocument();
  });

  it('marks the copied state and holds it for copiedFor milliseconds', async () => {
    stubClipboard(async () => undefined);
    vi.useFakeTimers({ shouldAdvanceTime: true });
    renderMaker(<CopyButton text="x" label="Copy" copiedFor={1600} />);
    expect(screen.getByRole('button', { name: 'Copy' })).not.toHaveAttribute('data-copied');
    await userEvent.click(screen.getByRole('button', { name: 'Copy' }));
    expect(screen.getByRole('button', { name: 'Copied' })).toHaveAttribute('data-copied');
    act(() => {
      vi.advanceTimersByTime(1400);
    });
    expect(screen.getByRole('button', { name: 'Copied' })).toBeInTheDocument();
    act(() => {
      vi.advanceTimersByTime(200);
    });
    expect(screen.getByRole('button', { name: 'Copy' })).not.toHaveAttribute('data-copied');
  });

  it('still copies through the copy command when the Clipboard API is refused', async () => {
    stubClipboard(async () => {
      throw new Error('denied');
    });
    let copiedText = '';
    const execCommand = vi.fn((command: string) => {
      copiedText = document.querySelector('textarea')?.value ?? '';
      return command === 'copy';
    });
    Object.defineProperty(document, 'execCommand', { value: execCommand, configurable: true });
    const onError = vi.fn();
    renderMaker(<CopyButton text="https://example.test/mcp" label="Copy" onError={onError} />);
    const button = screen.getByRole('button', { name: 'Copy' });
    await userEvent.click(button);
    expect(execCommand).toHaveBeenCalledWith('copy');
    expect(copiedText).toBe('https://example.test/mcp');
    expect(onError).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Copied' })).toHaveFocus();
    expect(document.querySelector('textarea')).toBeNull();
  });

  it('reports a refused clipboard and keeps its label', async () => {
    stubClipboard(async () => {
      throw new Error('denied');
    });
    const onError = vi.fn();
    renderMaker(<CopyButton text="x" label="Copy link" onError={onError} />);
    await userEvent.click(screen.getByRole('button', { name: 'Copy link' }));
    expect(onError).toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Copy link' })).toBeInTheDocument();
  });

  it('has no serious axe issues in its examples', async () => {
    expect(await auditExampleSet(copyButtonExamples)).toEqual([]);
  });
});
