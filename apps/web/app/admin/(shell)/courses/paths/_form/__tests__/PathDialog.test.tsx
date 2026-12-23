import { cleanup, fireEvent, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { PATH_ID } from '../../../../../../../test/learning-paths';
import { renderInTheme } from '../../../../../../../test/render';
import { savePathAction } from '../../_actions/actions';
import { PathDialog, type PathDialogProps } from '../PathDialog';

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock('../../_actions/actions', () => ({ savePathAction: vi.fn() }));

const saveWithoutAnswer = (path: PathDialogProps['path'], button: string): void => {
  renderInTheme(<PathDialog path={path} onSaved={vi.fn()} onClose={vi.fn()} />);
  fireEvent.change(screen.getByRole('textbox', { name: 'Name' }), { target: { value: 'Safety' } });
  fireEvent.click(screen.getByRole('button', { name: button }));
};

beforeEach(() => {
  vi.mocked(savePathAction).mockReset().mockRejectedValue(new Error('no answer'));
});
afterEach(cleanup);

it('sends people to the list when nobody knows whether a new path was made', async () => {
  saveWithoutAnswer(null, 'Make path');
  expect(await screen.findByText(/Look for it in the list before you try again/)).toBeTruthy();
});

it('does not say that of a path that is there already', async () => {
  saveWithoutAnswer({ id: PATH_ID, title: 'Sales', description: '' }, 'Save changes');
  expect(await screen.findByText(/may not have been saved/)).toBeTruthy();
  expect(screen.queryByText(/Look for it in the list/)).toBeNull();
});

it('says what a learning path is before one is made', () => {
  renderInTheme(<PathDialog path={null} onSaved={vi.fn()} onClose={vi.fn()} />);
  expect(screen.getByText(/A learning path is a set of courses people take in order/)).toBeTruthy();
});
