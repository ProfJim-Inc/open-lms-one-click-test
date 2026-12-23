import { fireEvent, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { auditExampleSet } from '../../../../test/examples';
import { renderMaker } from '../../../../test/render';
import { FileDrop } from '../FileDrop';
import { fileDropExamples } from '../FileDrop.examples';
import { formatBytes, matchesAccept } from '../fileRules';

const png = (bytes = 10): File => new File(['x'.repeat(bytes)], 'logo.png', { type: 'image/png' });
const pdf = new File(['%PDF'], 'brief.pdf', { type: 'application/pdf' });
const picker = (): HTMLInputElement =>
  document.querySelector('input[type="file"]') as HTMLInputElement;
const zone = (): HTMLElement => document.querySelector('[data-drop-zone]') as HTMLElement;

describe('FileDrop', () => {
  it('shows a labelled group with an Upload button and no visible native input', () => {
    renderMaker(<FileDrop label="School logo" />);
    expect(screen.getByRole('group', { name: 'School logo' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Upload' })).toBeInTheDocument();
    expect(picker()).not.toBeVisible();
  });

  it('opens the file picker from the Upload button and from the zone', async () => {
    renderMaker(<FileDrop label="School logo" />);
    const click = vi.spyOn(picker(), 'click');
    await userEvent.click(screen.getByRole('button', { name: 'Upload' }));
    await userEvent.click(zone());
    expect(click).toHaveBeenCalledTimes(2);
  });

  it('is reachable and usable by keyboard', async () => {
    renderMaker(<FileDrop label="School logo" />);
    const click = vi.spyOn(picker(), 'click');
    await userEvent.tab();
    expect(screen.getByRole('button', { name: 'Upload' })).toHaveFocus();
    await userEvent.keyboard('{Enter}');
    expect(click).toHaveBeenCalledTimes(1);
  });

  it('accepts a valid file, shows its name and the preview slot', async () => {
    const onChange = vi.fn();
    renderMaker(
      <FileDrop
        label="School logo"
        accept="image/*"
        onChange={onChange}
        preview={(file) => <span data-testid="preview">{file.type}</span>}
      />,
    );
    await userEvent.upload(picker(), png());
    expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ name: 'logo.png' }));
    expect(screen.getByText('logo.png')).toBeInTheDocument();
    expect(screen.getByTestId('preview')).toHaveTextContent('image/png');
  });

  it('shows the selected file as a row: icon, name, size and Remove, no MIME text', async () => {
    renderMaker(<FileDrop label="School logo" />);
    await userEvent.upload(picker(), png(3 * 1024));
    const row = document.querySelector('[data-selected-file]') as HTMLElement;
    expect(row).toHaveTextContent('logo.png');
    expect(row).toHaveTextContent('3 KB');
    expect(row).not.toHaveTextContent('image/png');
    expect(row.querySelector('[data-icon="file"]')).not.toBeNull();
    expect(screen.getByRole('button', { name: 'Remove logo.png' })).toBeInTheDocument();
  });

  it('starts from defaultValue and still clears', async () => {
    renderMaker(<FileDrop label="School logo" defaultValue={png()} />);
    expect(screen.getByText('logo.png')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Remove logo.png' }));
    expect(screen.queryByText('logo.png')).toBeNull();
  });

  it('rejects a file outside accept with an inline error', async () => {
    const onChange = vi.fn();
    renderMaker(<FileDrop label="School logo" accept=".png,.svg" onChange={onChange} />);
    fireEvent.change(picker(), { target: { files: [pdf] } });
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Upload' })).toHaveAccessibleDescription(
      'brief.pdf is not an accepted file type (.png, .svg).',
    );
  });

  it('rejects a file over maxBytes', async () => {
    renderMaker(<FileDrop label="School logo" maxBytes={1024} />);
    await userEvent.upload(picker(), png(2048));
    expect(screen.getByText('logo.png is 2 KB; the limit is 1 KB.')).toBeInTheDocument();
  });

  it('takes a dropped file and highlights the zone while dragging', () => {
    const onChange = vi.fn();
    renderMaker(<FileDrop label="School logo" onChange={onChange} />);
    fireEvent.dragEnter(zone(), { dataTransfer: { files: [] } });
    expect(zone()).toHaveAttribute('data-over', 'true');
    fireEvent.dragLeave(zone());
    expect(zone()).not.toHaveAttribute('data-over');
    fireEvent.drop(zone(), { dataTransfer: { files: [png()] } });
    expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ name: 'logo.png' }));
  });

  it('clears the selection with Remove', async () => {
    const onChange = vi.fn();
    renderMaker(<FileDrop label="School logo" onChange={onChange} />);
    await userEvent.upload(picker(), png());
    await userEvent.click(screen.getByRole('button', { name: 'Remove logo.png' }));
    expect(onChange).toHaveBeenLastCalledWith(null);
    expect(screen.queryByText('logo.png')).toBeNull();
  });

  it('ignores drops and the button when disabled', () => {
    const onChange = vi.fn();
    renderMaker(<FileDrop label="School logo" disabled onChange={onChange} />);
    fireEvent.drop(zone(), { dataTransfer: { files: [png()] } });
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Upload' })).toBeDisabled();
  });

  it('has no serious axe violations in its examples', async () => {
    expect(await auditExampleSet(fileDropExamples)).toEqual([]);
  });
});

describe('fileRules', () => {
  it.each([
    ['image/*', 'image/png', 'a.png', true],
    ['image/png', 'image/png', 'a.png', true],
    ['.svg, .png', 'image/png', 'A.PNG', true],
    ['.svg', 'image/png', 'a.png', false],
    ['', 'application/pdf', 'a.pdf', true],
  ])('accept %s with %s %s is %s', (accept, type, name, ok) => {
    expect(matchesAccept(new File([''], name, { type }), accept)).toBe(ok);
  });

  it.each([
    [512, '512 B'],
    [2048, '2 KB'],
    [5 * 1024 * 1024, '5 MB'],
    [1.5 * 1024 * 1024, '1.5 MB'],
  ])('formats %i bytes as %s', (bytes, text) => {
    expect(formatBytes(bytes)).toBe(text);
  });
});
