import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { renderInTheme } from '../../../../../../test/render';
import { Guide } from '../Guide';

afterEach(cleanup);

function open() {
  renderInTheme(<Guide />);
  fireEvent.click(screen.getByRole('button', { name: 'Guide' }));
  return screen.getByRole('dialog', { name: 'How connecting works' });
}

it('stays closed until an admin asks for it, and closes again', async () => {
  renderInTheme(<Guide />);
  expect(screen.queryByRole('dialog')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Guide' }));
  fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Close' }));
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
});

it('says what the admin does and what each learner goes through', () => {
  const dialog = within(open());
  const admin = dialog.getByRole('region', { name: 'What you do' });
  const learner = dialog.getByRole('region', { name: 'What each learner does' });
  expect(within(admin).getAllByRole('listitem')).toHaveLength(4);
  expect(within(learner).getAllByRole('listitem')).toHaveLength(4);
});

it('sends learners straight to signing in when the admin added the LMS for everyone', () => {
  const dialog = within(open());
  const [admin, learner] = ['What you do', 'What each learner does'].map((name) =>
    within(dialog.getByRole('region', { name })).getAllByRole('listitem'),
  );
  expect(admin?.[2]?.textContent).toContain('Learners start at step 3');
  expect(learner?.[2]?.textContent).toContain('Sign in');
});

it.each([
  ['Claude', 'lms-claude'],
  ['ChatGPT', 'lms-chatgpt'],
])('gives the client ID for %s, for when the URL is not enough', (name, clientId) => {
  const row = within(open()).getByText(clientId).closest('div');
  expect(row?.textContent).toContain(name);
  expect(row?.closest('li')?.textContent).toContain('Usually the URL is enough');
});
