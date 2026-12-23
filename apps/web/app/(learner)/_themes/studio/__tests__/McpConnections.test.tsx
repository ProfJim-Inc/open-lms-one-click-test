import { cleanup, fireEvent, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderInTheme } from '../../../../../test/render';
import { McpConnections } from '../McpConnections';

const url = 'https://learning.example.test/school/mcp';
const show = () => renderInTheme(<McpConnections url={url} providers={['claude', 'chatgpt']} />);

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  Reflect.deleteProperty(document, 'execCommand');
  window.getSelection()?.removeAllRanges();
});

describe('MCP connections', () => {
  it('switches the three-step guide by keyboard without changing the URL', async () => {
    show();
    expect(screen.getByRole('heading', { name: 'MCP connections' })).toBeTruthy();
    expect(screen.getAllByRole('listitem')).toHaveLength(3);
    expect(screen.getByText(/In Claude,/)).toBeTruthy();
    screen.getByRole('button', { name: 'ChatGPT' }).focus();
    await userEvent.keyboard('{Enter}');
    expect(screen.getByRole('button', { name: 'ChatGPT', pressed: true })).toBeTruthy();
    expect(screen.getByText(/In ChatGPT,/)).toBeTruthy();
    expect(screen.queryByText(/In Claude,/)).toBeNull();
    expect(screen.getByText(url)).toBeTruthy();
    expect(screen.getByText(/read-only/i)).toBeTruthy();
  });

  it.each([
    ['claude', 'lms-claude', 'lms-chatgpt'],
    ['chatgpt', 'lms-chatgpt', 'lms-claude'],
  ] as const)(
    'names the client ID for %s only as a way out, not as a step',
    (id, clientId, other) => {
      const { container } = renderInTheme(<McpConnections url={url} providers={[id]} />);
      const note = screen.getByText(clientId).closest('p');
      expect(note?.textContent).toMatch(/^Not connecting\?.*leave the secret empty\.$/);
      for (const step of screen.getAllByRole('listitem')) {
        expect(step.textContent).not.toMatch(/client/i);
      }
      expect(container.textContent).not.toContain(other);
    },
  );

  it.each([
    ['claude', 'Claude', 'ChatGPT'],
    ['chatgpt', 'ChatGPT', 'Claude'],
  ] as const)('omits unavailable providers and the selector for %s alone', (id, name, denied) => {
    const { container } = renderInTheme(<McpConnections url={url} providers={[id]} />);
    expect(container.textContent).toContain(name);
    expect(container.textContent).not.toContain(denied);
    expect(screen.queryByRole('button', { name })).toBeNull();
  });

  it('shows plain text without a focusable URL field', async () => {
    show();
    expect(screen.queryByRole('textbox')).toBeNull();
    await userEvent.click(screen.getByText(url));
    expect(document.activeElement).not.toBe(screen.getByText(url));
    await userEvent.tab();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Copy' }));
  });

  it('copies the exact URL, keeps its label and focus until done, and announces success', async () => {
    show();
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', { clipboard: { writeText } });
    const copy = screen.getByRole('button', { name: 'Copy' });
    copy.focus();
    fireEvent.click(copy);
    expect(copy.textContent).toBe('Copy');
    expect(await screen.findByText('Copied')).toBeTruthy();
    expect(document.activeElement).toBe(copy);
    expect(writeText).toHaveBeenCalledTimes(1);
    expect(writeText).toHaveBeenCalledWith(url);
  });

  it('stays on Copied when pressed again', async () => {
    show();
    const writeText = vi
      .fn()
      .mockResolvedValueOnce(undefined)
      .mockReturnValue(new Promise(() => {}));
    vi.stubGlobal('navigator', { clipboard: { writeText } });
    fireEvent.click(screen.getByRole('button', { name: 'Copy' }));
    const copied = await screen.findByRole('button', { name: 'Copied' });
    fireEvent.click(copied);
    expect(writeText).toHaveBeenCalledTimes(2);
    expect(copied.textContent).toBe('Copied');
  });

  it('copies the older way where the browser refuses the clipboard, and selects nothing', async () => {
    show();
    vi.stubGlobal('navigator', {
      clipboard: { writeText: () => Promise.reject(new Error('Denied')) },
    });
    const copied: (string | undefined)[] = [];
    document.execCommand = () => {
      copied.push(document.querySelector('textarea')?.value);
      return true;
    };
    fireEvent.click(screen.getByRole('button', { name: 'Copy' }));
    expect(await screen.findByText('Copied')).toBeTruthy();
    expect(copied).toEqual([url]);
    expect(screen.queryByText(/copy it manually/i)).toBeNull();
    expect(window.getSelection()?.toString()).toBe('');
  });

  it.each([undefined, { writeText: () => Promise.reject(new Error('Denied')) }])(
    'selects the read-only address for manual copy when clipboard access fails',
    async (clipboard) => {
      show();
      vi.stubGlobal('navigator', { clipboard });
      fireEvent.click(screen.getByRole('button', { name: 'Copy' }));
      expect(await screen.findByText(/copy it manually/i)).toBeTruthy();
      expect(window.getSelection()?.toString()).toBe(url);
    },
  );
});
