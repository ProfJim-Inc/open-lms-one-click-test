import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { navigation, resetNavigation } from '../../../../../test/next-navigation';
import { renderInTheme } from '../../../../../test/render';
import { saveMyName } from '../../../_client/learner-api';
import type { LearnerAccount } from '../../types';
import { Frame } from '../Frame';

vi.mock(
  'next/navigation',
  async () => (await import('../../../../../test/next-navigation')).navigationMock,
);
vi.mock('../../../_client/learner-api', async (original) => ({
  ...(await original<object>()),
  saveMyName: vi.fn(),
}));

const EMAIL = 'li.wei@example.org';
const BRAND = { logo: 'Example', picture: null, owner: 'Example' };
const user = userEvent.setup();

const frame = (name: string, account: LearnerAccount) => (
  <Frame
    person={{ name, hasAdminAccess: false }}
    account={account}
    brand={BRAND}
    look={null}
    background={null}
    signOutPath="/sign-out"
  >
    <h1>Page</h1>
  </Frame>
);
function openMenu(name = 'Li Wei', canChangeName = true) {
  const { rerender } = renderInTheme(frame(name, { email: EMAIL, canChangeName }));
  const button = screen.getByText(`${name}, open menu`).closest('summary')!;
  const menu = button.parentElement as HTMLDetailsElement;
  menu.open = true;
  return { button, menu, inMenu: within(menu), rerender };
}
const nameButton = () => screen.getByRole('button', { name: /, change your name$/ });
const field = () => screen.getByRole<HTMLInputElement>('textbox', { name: 'Your name' });
const press = (name: string) => user.click(screen.getByRole('button', { name }));

async function typeName(name: string) {
  await user.click(nameButton());
  await user.clear(field());
  if (name !== '') {
    await user.type(field(), name);
  }
}
const answers = (name: string) =>
  vi
    .mocked(saveMyName)
    .mockResolvedValue({ ok: true, data: { displayName: name, canChange: true } });
const fails = (code: string, status: number) =>
  vi
    .mocked(saveMyName)
    .mockResolvedValue({ ok: false, failure: { code, status, requestId: null } });

beforeEach(() => {
  resetNavigation('/');
  vi.mocked(saveMyName).mockReset();
});
afterEach(cleanup);

/** Where the next letter goes: at the end, with nothing selected. */
const expectCursorAtEnd = () => {
  const { value, selectionStart, selectionEnd } = field();
  expect(document.activeElement).toBe(field());
  expect([selectionStart, selectionEnd]).toEqual([value.length, value.length]);
};

describe('the name', () => {
  it('is one button with its pencil, called by the words it shows', () => {
    openMenu();
    expect(nameButton().getAttribute('aria-label')).toBe('Li Wei, change your name');
    expect(nameButton().textContent).toBe('Li Wei');
    expect(nameButton().querySelector('svg')?.getAttribute('data-icon')).toBe('pencil');
  });

  it('is plain text when a directory gives it', () => {
    const { inMenu } = openMenu('Li Wei', false);
    expect(inMenu.getByText('Li Wei').closest('button')).toBeNull();
    expect(screen.queryByRole('button', { name: /change your name/ })).toBeNull();
  });

  it.each([
    ['a press', () => user.click(nameButton())],
    [
      'the keyboard',
      async () => {
        nameButton().focus();
        await user.keyboard('{Enter}');
      },
    ],
  ])('turns into a field by %s, with the cursor at the end', async (_how, start) => {
    openMenu();
    await start();
    expect(field().value).toBe('Li Wei');
    expectCursorAtEnd();
  });

  it('takes a double click as one: the second selects nothing in the new field', async () => {
    openMenu();
    await user.click(nameButton());
    expect(fireEvent.mouseDown(field(), { detail: 2 })).toBe(false);
    expect(fireEvent.mouseDown(field(), { detail: 1 })).toBe(true);
    expect(fireEvent.mouseDown(field(), { detail: 2 })).toBe(true);
  });

  it('starts empty for someone who has no name yet', async () => {
    openMenu(EMAIL);
    await user.click(nameButton());
    expect(field().value).toBe('');
  });

  it('leaves the rest of the menu where it is while it is a field', async () => {
    const { inMenu } = openMenu();
    const kept = [inMenu.getByText(EMAIL), inMenu.getByText('Analytics')];
    await user.click(nameButton());
    expect([inMenu.getByText(EMAIL), inMenu.getByText('Analytics')]).toEqual(kept);
    expect(inMenu.getByText('Sign out')).toBeTruthy();
  });

  it('is followed by Cancel, Save and then the links', async () => {
    const { inMenu } = openMenu();
    await user.click(nameButton());
    const order = [];
    for (let i = 0; i < 3; i += 1) {
      await user.tab();
      order.push(document.activeElement);
    }
    const buttons = ['Cancel', 'Save'].map((name) => screen.getByRole('button', { name }));
    expect(order).toEqual([...buttons, inMenu.getByText('Analytics')]);
  });
});

describe('leaving without a change', () => {
  it.each([
    ['Cancel', () => press('Cancel')],
    ['Escape', () => user.keyboard('{Escape}')],
  ])('%s goes back to the name', async (_how, leave) => {
    const { menu, inMenu } = openMenu();
    await typeName('Someone Else');
    await leave();
    expect(menu.open).toBe(true);
    expect(inMenu.getByText('Li Wei')).toBeTruthy();
    expect(document.activeElement).toBe(nameButton());
    expect(saveMyName).not.toHaveBeenCalled();
  });

  it('a second Escape closes the menu, with the focus on its button', async () => {
    const { button, menu } = openMenu();
    await user.click(nameButton());
    await user.keyboard('{Escape}{Escape}');
    expect(menu.open).toBe(false);
    expect(document.activeElement).toBe(button);
  });

  it('Escape on a link too leaves the edit first', async () => {
    const { menu, inMenu } = openMenu();
    await typeName('Someone Else');
    inMenu.getByText('Analytics').focus();
    await user.keyboard('{Escape}');
    expect(menu.open).toBe(true);
    expect(screen.queryByRole('textbox')).toBeNull();
  });

  it('a second quick click on Cancel does not land on the link that moves up', () => {
    const { inMenu } = openMenu();
    const link = inMenu.getByText('Analytics');
    expect(fireEvent.mouseDown(link, { detail: 2 })).toBe(false);
    expect(fireEvent.click(link, { detail: 2 })).toBe(false);
  });

  it('a press outside closes the menu, which opens again without the field', async () => {
    const { menu } = openMenu();
    await typeName('Someone Else');
    fireEvent.pointerDown(document.body);
    expect(menu.open).toBe(false);
    fireEvent(menu, new Event('toggle'));
    menu.open = true;
    expect(screen.queryByRole('textbox')).toBeNull();
  });

  it('sends nothing for the name as it was', async () => {
    openMenu();
    await user.click(nameButton());
    await press('Save');
    expect(saveMyName).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(nameButton());
  });
});

describe('saving', () => {
  it('shows the new name and initials at once, says so, and returns to the name', async () => {
    answers('Mei Lin');
    const { button, inMenu } = openMenu();
    await typeName('  Mei Lin ');
    await user.keyboard('{Enter}');

    expect(saveMyName).toHaveBeenCalledExactlyOnceWith('Mei Lin');
    expect(inMenu.getByText('Mei Lin')).toBeTruthy();
    expect(button.querySelector('[aria-hidden]')?.textContent).toBe('ML');
    expect(screen.getByRole('status').textContent).toBe('Your name is now Mei Lin.');
    expect(document.activeElement).toBe(nameButton());
    expect(navigation.refresh).toHaveBeenCalledOnce();
  });

  it('gives way to what the server says next', async () => {
    answers('Mei Lin');
    const { inMenu, rerender } = openMenu();
    await typeName('Mei Lin');
    await press('Save');
    rerender(frame('Changed By Admin', { email: EMAIL, canChangeName: true }));
    expect(inMenu.getByText('Changed By Admin')).toBeTruthy();
  });

  it('sends once, however often Save is pressed, and keeps the field meanwhile', async () => {
    let finish = (): void => undefined;
    vi.mocked(saveMyName).mockReturnValue(
      new Promise((resolve) => {
        finish = () => resolve({ ok: true, data: { displayName: 'Mei Lin', canChange: true } });
      }),
    );
    openMenu();
    await typeName('Mei Lin');
    await press('Save');
    await press('Saving');
    await press('Cancel');
    expect(saveMyName).toHaveBeenCalledOnce();
    expect(field().value).toBe('Mei Lin');
    await act(async () => finish());
    expect(screen.queryByRole('textbox')).toBeNull();
  });
});

describe('a name that is not saved', () => {
  it.each([
    ['an empty name', ''],
    ['only spaces', '   '],
    ['a name that is too long', 'a'.repeat(201)],
  ])('says beside the field what is wrong with %s, and sends nothing', async (_what, typed) => {
    openMenu();
    await user.click(nameButton());
    fireEvent.change(field(), { target: { value: typed } });
    await press('Save');
    expect(screen.getByRole('alert').textContent).toBe('Enter a name of up to 200 characters.');
    expect(field().getAttribute('aria-invalid')).toBe('true');
    expect(field().getAttribute('aria-describedby')).toBe(screen.getByRole('alert').id);
    expect(document.activeElement).toBe(field());
    expect(saveMyName).not.toHaveBeenCalled();
  });

  it.each([
    ['offline', 0, /Check your connection/],
    ['internal', 500, /Check your connection/],
    ['unauthenticated', 401, /signed out/],
    ['conflict', 409, /directory/],
    ['validation_failed', 400, /up to 200 characters/],
    ['forbidden', 403, /not saved/],
  ])('after %s it says why in plain words and keeps the text', async (code, status, words) => {
    fails(code, status);
    openMenu();
    await typeName('Mei Lin');
    await press('Save');
    await waitFor(() => expect(screen.getByRole('alert').textContent).toMatch(words));
    expect(field().value).toBe('Mei Lin');
    expectCursorAtEnd();
    expect(navigation.refresh).not.toHaveBeenCalled();
  });

  it('names the hidden characters that came with a pasted name', async () => {
    openMenu();
    await user.click(nameButton());
    fireEvent.change(field(), { target: { value: 'Mei\u200BLin' } });
    await press('Save');
    expect(screen.getByRole('alert').textContent).toMatch(/hidden characters/);
    expect(saveMyName).not.toHaveBeenCalled();
  });

  it('says the same problem again, back in the field, when Save is pressed again', async () => {
    openMenu();
    await typeName('');
    await press('Save');
    const first = screen.getByRole('alert');
    await press('Save');
    expect(screen.getByRole('alert')).not.toBe(first);
    expect(document.activeElement).toBe(field());
  });

  it('is told once outside the menu when that was closed meanwhile', async () => {
    let fail = (): void => undefined;
    vi.mocked(saveMyName).mockReturnValue(
      new Promise((resolve) => {
        const failure = { code: 'internal', status: 500, requestId: null };
        fail = () => resolve({ ok: false, failure });
      }),
    );
    const { menu } = openMenu();
    const turn = (open: boolean) => {
      menu.open = open;
      fireEvent(menu, new Event('toggle'));
    };
    turn(true);
    await typeName('Mei Lin');
    await press('Save');
    turn(false);
    await act(async () => fail());
    expect(screen.getByRole('status').textContent).toMatch(/not saved/);
    turn(true);
    expect(screen.getByRole('status').textContent).toBe('');
    expect(screen.getByRole('alert').textContent).toMatch(/not saved/);
  });

  it('says it between the field and the email', async () => {
    fails('internal', 500);
    const { inMenu } = openMenu();
    await typeName('Mei Lin');
    await press('Save');
    const why = screen.getByRole('alert');
    const after = Node.DOCUMENT_POSITION_FOLLOWING;
    expect(field().compareDocumentPosition(why)).toBe(after);
    expect(why.compareDocumentPosition(inMenu.getByText(EMAIL))).toBe(after);
  });

  it('forgets the problem once the person types again', async () => {
    fails('internal', 500);
    openMenu();
    await typeName('Mei Lin');
    await press('Save');
    await user.type(field(), 'g');
    expect(screen.queryByRole('alert')).toBeNull();
    expect(field().getAttribute('aria-invalid')).toBeNull();
  });
});
