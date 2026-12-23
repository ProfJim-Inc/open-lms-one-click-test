import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PERSON_ID } from '../../../../../../test/people';
import { renderInTheme } from '../../../../../../test/render';
import { addPersonAction } from '../../_actions/actions';
import type { AddResult } from '../../_actions/change';
import { AddPerson } from '../AddPerson';

const router = { push: vi.fn(), replace: vi.fn(), refresh: vi.fn() };
vi.mock('next/navigation', () => ({ useRouter: () => router }));
vi.mock('../../_actions/actions', () => ({ addPersonAction: vi.fn() }));

const action = vi.mocked(addPersonAction);
const answer = (result: AddResult) => action.mockResolvedValue(result);
const field = (name: string) => screen.getByRole('textbox', { name }) as HTMLInputElement;
const submit = () => screen.getByRole('button', { name: /Add person|Adding/ });
const alertText = async () => (await screen.findByRole('alert')).textContent;

async function fill(name: string, email: string): Promise<void> {
  if (name !== '') {
    await userEvent.type(field('Name'), name);
  }
  if (email !== '') {
    await userEvent.type(field('Email'), email);
  }
}
async function add(name = 'Ben Carter', email = 'ben.carter@example.org'): Promise<void> {
  await fill(name, email);
  await userEvent.click(submit());
}

beforeEach(() => {
  action.mockReset();
  answer({ kind: 'added', id: PERSON_ID });
  Object.values(router).forEach((mock) => mock.mockReset());
  renderInTheme(<AddPerson />);
});
afterEach(cleanup);

describe('the add page', () => {
  it('is named in its heading, with a way back to the list', () => {
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Add a person');
    expect(screen.getByRole('link', { name: 'People' }).getAttribute('href')).toBe('/admin/people');
  });

  it('says that no invite is sent, where to send one and how sign-in finds the person', () => {
    expect(screen.getByText(/No invite is sent.*from their row/)).toBeTruthy();
    expect(screen.getByText(/matched to it the first time they sign in/)).toBeTruthy();
  });

  it('starts in the name field', () => {
    expect(document.activeElement).toBe(field('Name'));
  });

  it('takes no more text than the API accepts', () => {
    expect([field('Name').maxLength, field('Email').maxLength]).toEqual([200, 254]);
  });
});

describe('adding', () => {
  it('sends the name trimmed and the email in lower case', async () => {
    await add('  Ben Carter ', 'Ben.Carter@Example.org');
    expect(action).toHaveBeenCalledWith({
      displayName: 'Ben Carter',
      email: 'ben.carter@example.org',
    });
  });

  it('goes to the new person, saying they were just added', async () => {
    answer({ kind: 'added', id: PERSON_ID });
    await add();
    await waitFor(() =>
      expect(router.push).toHaveBeenCalledWith(`/admin/people/${PERSON_ID}?added=1`),
    );
  });

  it('stays busy, with nothing alarming, while the page moves to them', async () => {
    answer({ kind: 'added', id: PERSON_ID });
    await add();
    await waitFor(() => expect(router.push).toHaveBeenCalled());
    expect(submit().getAttribute('aria-busy')).toBe('true');
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('sends one request for a second Enter while moving to the new person', async () => {
    answer({ kind: 'added', id: PERSON_ID });
    await add();
    await waitFor(() => expect(router.push).toHaveBeenCalled());
    await userEvent.type(field('Email'), '{Enter}');
    expect(action).toHaveBeenCalledTimes(1);
  });

  it('offers a search for the taken email, cut to what a search can hold', async () => {
    answer({ kind: 'email_taken' });
    const long = `${'a'.repeat(120)}@example.org`;
    await fill('Ben Carter', '');
    await userEvent.click(field('Email'));
    await userEvent.paste(long);
    await userEvent.click(submit());
    const link = await screen.findByRole('link', { name: 'Find the person with this email' });
    expect(new URL(link.getAttribute('href') ?? '', 'http://x').searchParams.get('q')).toBe(
      long.slice(0, 100),
    );
  });

  it('sends one request for two quick presses of Enter', async () => {
    action.mockReturnValue(new Promise(() => undefined));
    await fill('Ben Carter', 'ben.carter@example.org');
    await userEvent.keyboard('{Enter}{Enter}');
    expect(action).toHaveBeenCalledTimes(1);
  });

  it('sends one request for a double click', async () => {
    action.mockReturnValue(new Promise(() => undefined));
    await fill('Ben Carter', 'ben.carter@example.org');
    await userEvent.dblClick(submit());
    expect(action).toHaveBeenCalledTimes(1);
  });

  it('sends one request for two clicks before the button shows it is busy', async () => {
    action.mockReturnValue(new Promise(() => undefined));
    await fill('Ben Carter', 'ben.carter@example.org');
    act(() => {
      fireEvent.click(submit());
      fireEvent.click(submit());
    });
    expect(action).toHaveBeenCalledTimes(1);
  });
});

describe('what is typed is checked here first, with the rules the API has', () => {
  it.each<[string, string, string, string]>([
    ['no name', '', 'a@example.org', 'Enter a name of up to 200 characters.'],
    ['a name of spaces', '   ', 'a@example.org', 'Enter a name of up to 200 characters.'],
    ['no email', 'Ben', '', 'Enter a valid email address of up to 254 characters.'],
    [
      'an email that is not one',
      'Ben',
      'nope',
      'Enter a valid email address of up to 254 characters.',
    ],
  ])('%s', async (_name, name, email, message) => {
    await add(name, email);
    expect(screen.getByText(message)).toBeTruthy();
    expect(action).not.toHaveBeenCalled();
  });

  it('marks both fields when both are wrong, and goes to the first', async () => {
    await userEvent.click(submit());
    expect(field('Name').getAttribute('aria-invalid')).toBe('true');
    expect(field('Email').getAttribute('aria-invalid')).toBe('true');
    expect(document.activeElement).toBe(field('Name'));
  });
});

describe('what the API answers', () => {
  it('puts a refused field on that field', async () => {
    answer({ kind: 'invalid', fields: ['email'] });
    await add();
    await waitFor(() => expect(field('Email').getAttribute('aria-invalid')).toBe('true'));
    expect(document.activeElement).toBe(field('Email'));
  });

  it('puts "already used" on the email field, and offers to find that person', async () => {
    answer({ kind: 'email_taken' });
    await add();
    expect(await screen.findByText('Another person already uses this email.')).toBeTruthy();
    expect(field('Email').getAttribute('aria-invalid')).toBe('true');
    expect(
      screen.getByRole('link', { name: 'Find the person with this email' }).getAttribute('href'),
    ).toBe('/admin/people?q=ben.carter%40example.org');
  });

  it('keeps what was typed after a refusal', async () => {
    answer({ kind: 'email_taken' });
    await add();
    await screen.findByText('Another person already uses this email.');
    expect([field('Name').value, field('Email').value]).toEqual([
      'Ben Carter',
      'ben.carter@example.org',
    ]);
  });

  it('can be sent again after a refusal', async () => {
    answer({ kind: 'email_taken' });
    await add();
    await screen.findByText('Another person already uses this email.');
    await userEvent.click(submit());
    await waitFor(() => expect(action).toHaveBeenCalledTimes(2));
  });

  it.each<[string, AddResult, string]>([
    ['permission taken away', { kind: 'refused' }, 'You no longer have permission to add people.'],
    ['no answer', { kind: 'unreachable' }, 'may or may not have been added'],
    ['an unexpected failure', { kind: 'failed', requestId: null }, 'was not added. Try again.'],
    ['a failure with a reference', { kind: 'failed', requestId: 'req-8' }, 'Reference: req-8'],
  ])('says so for %s', async (_name, result, text) => {
    answer(result);
    await add();
    expect(await alertText()).toContain(text);
  });

  it('says the form could not be sent when the call itself fails, without the error text', async () => {
    action.mockRejectedValue(new Error('secret-detail'));
    await add();
    expect(await alertText()).toContain('could not be sent');
    expect(document.body.textContent).not.toContain('secret-detail');
  });

  it('reloads through the sign-in check when signed out meanwhile', async () => {
    answer({ kind: 'signed_out' });
    await add();
    await waitFor(() => expect(router.refresh).toHaveBeenCalledTimes(1));
  });
});
