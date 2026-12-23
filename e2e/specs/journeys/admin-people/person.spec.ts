import type { Page } from '@playwright/test';
import { expect, test } from '../../../fixtures/test';
import { expectNoA11yViolations } from '../../../helpers/a11y';
import { expectNoHorizontalOverflow } from '../../../helpers/layout';
import { controlPeople, peopleRequests } from '../../../helpers/people-api';
import { expectTouchTarget } from '../../../helpers/targets';
import { FIXTURES } from '../../../mock-api/people-data';
import { BROKEN_REQUEST_ID, PEOPLE } from '../../../mock-api/personas';
import { PeoplePage } from '../../../pages/people-page';

const HTTP_OK = 200;
const NARROWEST = { width: 320, height: 640 };
// The mock API puts this in every error message; the page must never show an API's words.
const RAW_API_TEXT = 'must never reach the page';
const READ_ONLY = 'You can see people, but not change them.';
const ABOVE_YOU = 'This person has permissions you do not have, so you cannot change them.';
const STALE =
  'Someone else changed this person while you had the page open. You now see them as they are.';
const BY_HAND = 'manual';

async function expectSound(people: PeoplePage, page: Page): Promise<void> {
  await expectNoA11yViolations(page);
  await expectNoHorizontalOverflow(page);
  await expect(people.main.getByText(RAW_API_TEXT)).toHaveCount(0);
}

test.describe('one person', () => {
  test('an IT admin opens a person from the list and renames them', async ({
    page,
    signInAs,
    isMobile,
  }) => {
    const people = new PeoplePage(page);
    await signInAs('it-admin');
    await people.openList('?q=mbeki');
    if (isMobile) {
      await expectTouchTarget(people.button('Clear search'), 'clear search');
    }

    await test.step('the name in the list leads to their own page', async () => {
      await people.person('Grace Mbeki').click();
      await expect(page).toHaveURL(new RegExp(`/admin/people/${FIXTURES.plain}$`));
      await expect(people.heading('Grace Mbeki')).toBeVisible();
      await expect(people.section('Details').getByText('Can sign in.')).toBeVisible();
      await expect(people.section('Groups').getByRole('listitem')).toHaveText([
        /Book club.*Added by hand/,
        /Engineering.*From the sync/,
      ]);
      await expectSound(people, page);
    });

    await test.step('every control is big enough for a thumb', async () => {
      if (!isMobile) {
        return;
      }
      await expectTouchTarget(people.button('Edit'), 'edit');
      await expectTouchTarget(people.role('Creator'), 'a role switch');
      await expectTouchTarget(people.button('Deactivate'), 'deactivate');
      await expectTouchTarget(people.link('People'), 'back to the list');
    });

    await test.step('an email is fixed once the person has signed in, with the reason', async () => {
      await people.button('Edit').click();
      await expect(people.field('Email')).toHaveAttribute('readonly', '');
      await expect(people.main.getByText(/Fixed after the first sign-in/)).toBeVisible();
      await expectSound(people, page);
    });

    await test.step('an empty name is refused before anything is sent', async () => {
      await people.field('Name').fill('');
      await people.button('Save').click();
      await expect(people.main.getByText('Enter a name of up to 200 characters.')).toBeVisible();
      await expectSound(people, page);
    });

    await test.step('a new name is saved and shown everywhere', async () => {
      await people.field('Name').fill('Grace Mbeki-Ndlovu');
      await people.button('Save').click();
      await expect(people.heading('Grace Mbeki-Ndlovu')).toBeVisible();
      await expect(people.main.getByRole('status').getByText('Saved.')).toBeVisible();
      await expect(people.button('Edit')).toBeFocused();
    });

    await test.step('the list shows the new name without a reload', async () => {
      await people.link('People').click();
      await people.search.fill('ndlovu');
      await expect(people.person('Grace Mbeki-Ndlovu')).toBeVisible();
    });
  });

  test('the email of someone who never signed in can be changed, unless it is taken', async ({
    page,
    signInAs,
  }) => {
    const people = new PeoplePage(page);
    await signInAs('it-admin');
    await people.openPerson(FIXTURES.invited);
    await expect(people.section('Details').getByText('Has not signed in yet.')).toBeVisible();
    await people.button('Edit').click();

    await test.step('an email another person uses is refused on the field', async () => {
      await people.field('Email').fill('grace.mbeki@example.org');
      await people.button('Save').click();
      await expect(people.main.getByText('Another person already uses this email.')).toBeVisible();
      await expect(people.field('Email')).toHaveAttribute('aria-invalid', 'true');
      await expect(people.field('Email')).toHaveValue('grace.mbeki@example.org');
      await expectSound(people, page);
    });

    await test.step('a free one is saved', async () => {
      await people.field('Email').fill('Ben.Carter@Example.com');
      await people.button('Save').click();
      await expect(people.section('Details').getByText('ben.carter@example.com')).toBeVisible();
    });
  });

  test('deactivate and reactivate each ask first and say what they mean', async ({
    page,
    signInAs,
    isMobile,
  }) => {
    const people = new PeoplePage(page);
    await signInAs('it-admin');
    await people.openPerson(FIXTURES.plain);

    await test.step('the question says what deactivating means', async () => {
      await people.button('Deactivate').click();
      await expect(people.dialog.getByText('Deactivate Grace Mbeki?')).toBeVisible();
      await expect(people.dialog.getByText(/will not be able to sign in/)).toBeVisible();
      await expectSound(people, page);
      if (isMobile) {
        await expectTouchTarget(people.dialogButton('Cancel'), 'cancel');
        await expectTouchTarget(people.dialogButton('Deactivate'), 'confirm');
      }
    });

    await test.step('Escape changes nothing and returns to the button', async () => {
      await page.keyboard.press('Escape');
      await expect(people.dialog).toHaveCount(0);
      await expect(people.button('Deactivate')).toBeFocused();
      await expect(
        people.section('Account').getByText('Can sign in.', { exact: true }),
      ).toBeVisible();
    });

    await test.step('confirming deactivates, and the same button now reactivates', async () => {
      await people.button('Deactivate').click();
      await people.dialogButton('Deactivate').click();
      await expect(
        people.main.getByText('Grace Mbeki is deactivated and cannot sign in.'),
      ).toBeVisible();
      await expect(people.section('Account').getByText(/Cannot sign in/)).toBeVisible();
      await expect(people.button('Reactivate')).toBeVisible();
      await expectSound(people, page);
    });

    await test.step('reactivating asks too, then lets them sign in again', async () => {
      await people.button('Reactivate').click();
      await expect(people.dialog.getByText(/sign in again, with the roles they had/)).toBeVisible();
      await expectSound(people, page);
      await people.dialogButton('Reactivate').click();
      await expect(people.main.getByText('Grace Mbeki can sign in again.')).toBeVisible();
      await expect(people.button('Deactivate')).toBeVisible();
    });
  });

  test('giving a role asks first; removing one is immediate', async ({ page, signInAs }) => {
    const people = new PeoplePage(page);
    await signInAs('it-admin');
    await people.openPerson(FIXTURES.plain);

    await test.step('each role says in one line what it allows', async () => {
      const roles = people.section('Roles');
      await expect(roles.getByText('Can do everything in the admin area.')).toBeVisible();
      await expect(roles.getByText('Can manage courses.')).toBeVisible();
    });

    await test.step('the question names the person, the role and what it allows', async () => {
      await people.role('Manager').click();
      await expect(people.dialog.getByText('Give Grace Mbeki the Manager role?')).toBeVisible();
      await expect(people.dialog.getByText('Can see people and see progress.')).toBeVisible();
      await expectSound(people, page);
    });

    await test.step('Cancel gives nothing', async () => {
      await people.dialogButton('Cancel').click();
      await expect(people.dialog).toHaveCount(0);
      await expect(people.role('Manager')).toHaveAttribute('aria-checked', 'false');
    });

    await test.step('the keyboard alone can give it', async () => {
      await people.role('Manager').focus();
      await page.keyboard.press('Space');
      await expect(people.dialogButton('Give role')).toBeFocused();
      await page.keyboard.press('Enter');
      await expect(people.main.getByText('Grace Mbeki now has the Manager role.')).toBeVisible();
      await expect(people.role('Manager')).toHaveAttribute('aria-checked', 'true');
      await expectSound(people, page);
    });

    await test.step('removing it takes one click', async () => {
      await people.role('Manager').click();
      await expect(people.dialog).toHaveCount(0);
      await expect(
        people.main.getByText('Grace Mbeki no longer has the Manager role.'),
      ).toBeVisible();
      await expect(people.role('Manager')).toHaveAttribute('aria-checked', 'false');
    });
  });

  test('a role another source also gives stays after removing it here, and the page says so', async ({
    page,
    signInAs,
  }) => {
    const people = new PeoplePage(page);
    await signInAs('it-admin');
    await people.openPerson(FIXTURES.twoSources);
    await expect(
      people.main.getByText(/Also given by your directory sync. Removing it here will not/),
    ).toBeVisible();
    await people.role('Creator').click();
    await expect(
      people.main.getByText(
        'Removed here, but Farid Haddad still has the Creator role from your directory sync.',
      ),
    ).toBeVisible();
    await expect(people.role('Creator')).toHaveAttribute('aria-checked', 'true');
    await expect(people.role('Creator')).toBeDisabled();
    await expectSound(people, page);
  });
});

test.describe('what the API refuses, in plain words next to the action', () => {
  test('deactivating yourself is not offered, and the page says why', async ({
    page,
    signInAs,
  }) => {
    const people = new PeoplePage(page);
    await signInAs('it-admin');
    await people.openPerson(PEOPLE['it-admin'].id);
    await expect(people.button('Deactivate')).toBeDisabled();
    await expect(
      people.section('Account').getByText('You cannot deactivate your own account.'),
    ).toBeVisible();
    await expectSound(people, page);
  });

  test('your own last role that manages roles is not offered for removal, with the reason', async ({
    page,
    signInAs,
  }) => {
    const people = new PeoplePage(page);
    await signInAs('admin');
    await people.openPerson(PEOPLE.admin.id);
    await expect(people.role('Admin')).toBeDisabled();
    await expect(people.role('Admin')).toHaveAttribute('aria-checked', 'true');
    await expect(
      people
        .section('Roles')
        .getByText(
          'This is your last role that lets you manage roles, so you cannot remove it. Ask another admin.',
        ),
    ).toBeVisible();
    await expectSound(people, page);
  });

  test('a deactivated person is offered no new role, with the reason', async ({
    page,
    signInAs,
  }) => {
    const people = new PeoplePage(page);
    await signInAs('it-admin');
    await people.openPerson(FIXTURES.deactivated);
    await expect(people.role('Creator')).toBeDisabled();
    await expect(
      people
        .section('Roles')
        .getByText('This person is deactivated, so they cannot be given this role.')
        .first(),
    ).toBeVisible();
    await expectSound(people, page);
  });

  test('the last active IT admin keeps the role', async ({ page, signInAs }) => {
    const people = new PeoplePage(page);
    await signInAs('it-admin');
    await people.openPerson(PEOPLE['it-admin'].id);
    // With the Admin role too, giving up IT admin would still leave them able to manage roles.
    await people.role('Admin').click();
    await people.dialogButton('Give role').click();
    await expect(people.role('Admin')).toHaveAttribute('aria-checked', 'true');
    await people.role('IT admin').click();
    await expect(people.section('Roles').getByRole('alert')).toHaveText(
      'This is the last active IT admin. First give the IT admin role to someone else who has signed in.',
    );
    await expect(people.role('IT admin')).toHaveAttribute('aria-checked', 'true');
    await expectSound(people, page);
  });

  test('an admin is not offered changes to someone above them, or a role above their own', async ({
    page,
    signInAs,
  }) => {
    const people = new PeoplePage(page);
    await signInAs('admin');

    await test.step('an IT admin is shown, with the reason and no controls', async () => {
      await people.openPerson(PEOPLE['it-admin'].id);
      await expect(people.main.getByText(ABOVE_YOU)).toBeVisible();
      await expect(people.main.getByRole('button', { name: /Edit|Deactivate/ })).toHaveCount(0);
      await expect(people.main.getByRole('switch')).toHaveCount(0);
      await expect(people.section('Roles').getByText('IT admin')).toBeVisible();
      await expectSound(people, page);
    });

    await test.step('the IT admin role is not theirs to give, and the page says why', async () => {
      await people.openPerson(FIXTURES.plain);
      await expect(people.role('IT admin')).toBeDisabled();
      await expect(
        people
          .section('Roles')
          .getByText(
            'This role allows more than your own roles do, so you cannot give or remove it.',
          ),
      ).toBeVisible();
      await expect(people.role('Admin')).toBeEnabled();
      await expectSound(people, page);
    });
  });

  test('a person changed behind the page: the refusal says so and shows them as they are', async ({
    page,
    signInAs,
    request,
  }) => {
    const people = new PeoplePage(page);
    const token = await signInAs('admin');
    await people.openPerson(FIXTURES.plain);
    await expect(people.button('Deactivate')).toBeVisible();

    // Another admin makes this person an IT admin while the page is open.
    await controlPeople(request, token, {
      op: 'edit',
      id: FIXTURES.plain,
      patch: { roles: [{ role: 'it_admin', sources: [BY_HAND] }] },
    });
    await people.button('Deactivate').click();
    await people.dialogButton('Deactivate').click();

    await expect(people.main.getByText(STALE)).toBeVisible();
    await expect(people.section('Account').getByRole('alert')).toHaveText(ABOVE_YOU);
    await expect(people.main.getByRole('button', { name: /Edit|Deactivate/ })).toHaveCount(0);
    await expect(people.section('Roles').getByText('IT admin')).toBeVisible();
    await expectSound(people, page);
  });

  test('a role refusal stays next to the role once the page shows the viewer as they now are', async ({
    page,
    signInAs,
    request,
  }) => {
    const people = new PeoplePage(page);
    const token = await signInAs('admin');
    await people.openPerson(FIXTURES.twoSources);
    // Another admin takes the viewer's admin role away while the page is open.
    await controlPeople(request, token, {
      op: 'edit',
      id: PEOPLE.admin.id,
      patch: { roles: [{ role: 'manager', sources: [BY_HAND] }] },
    });
    await people.role('Creator').click();
    await expect(people.section('Roles').getByRole('alert')).toHaveText(
      'You no longer have permission to do this. Your access changed while this page was open.',
    );
    await expect(people.main.getByText(READ_ONLY)).toBeVisible();
    await expect(people.main.getByRole('switch')).toHaveCount(0);
    await expectSound(people, page);
  });

  test('a person removed behind the page: the page says they no longer exist', async ({
    page,
    signInAs,
    request,
  }) => {
    const people = new PeoplePage(page);
    const token = await signInAs('it-admin');
    await people.openPerson(FIXTURES.plain);
    await controlPeople(request, token, { op: 'remove', id: FIXTURES.plain });
    await people.role('Creator').click();
    await people.dialogButton('Give role').click();
    await expect(people.heading('This person no longer exists')).toBeVisible();
    await expectSound(people, page);
    await people.link('Back to people').click();
    await expect(people.heading('Your people')).toBeVisible();
  });

  for (const id of ['99999999-9999-4999-8999-999999999999', 'not-an-id']) {
    test(`an address with nobody behind it (${id}) says so`, async ({ page, signInAs }) => {
      const people = new PeoplePage(page);
      await signInAs('it-admin');
      const response = await people.openPerson(id);
      expect(response?.status()).toBe(HTTP_OK);
      await expect(people.heading('This person does not exist')).toBeVisible();
      await expect(people.link('Back to people')).toBeVisible();
      await expectSound(people, page);
    });
  }

  test('when the API fails during a change, the page says what is and is not known', async ({
    page,
    signInAs,
    request,
  }) => {
    const people = new PeoplePage(page);
    const token = await signInAs('it-admin');
    await people.openPerson(FIXTURES.twoSources);
    const roles = people.section('Roles');

    await test.step('no answer: it may or may not be saved, with a reload', async () => {
      await controlPeople(request, token, { op: 'fail', mode: 'down' });
      await people.role('Creator').click();
      await expect(roles.getByRole('alert')).toContainText('may or may not have been saved');
      await expectSound(people, page);
      await controlPeople(request, token, { op: 'fail', mode: null });
      const reads = async () =>
        (await peopleRequests(request, token)).filter((line) => line.startsWith('GET /people/'))
          .length;
      const before = await reads();
      await people.button('Reload').click();
      await expect(roles.getByRole('alert')).toHaveCount(0);
      // The reload reads the person again; breaking the API before that would break the page.
      await expect.poll(reads).toBeGreaterThan(before);
    });

    await test.step('an unexpected answer: not saved, with a reference', async () => {
      await controlPeople(request, token, { op: 'fail', mode: 'broken' });
      await people.role('Creator').click();
      await expect(roles.getByRole('alert')).toContainText(`Reference: ${BROKEN_REQUEST_ID}`);
      await expectSound(people, page);
    });

    await test.step('access to people taken away meanwhile: the page says so', async () => {
      await controlPeople(request, token, { op: 'fail', mode: 'forbidden' });
      await people.role('Creator').click();
      await expect(people.main.getByText('You can no longer see people')).toBeVisible();
      await expect(page).toHaveTitle('People · Open LMS admin');
      await expectSound(people, page);
    });
  });

  test('a person page that cannot be loaded says why and recovers', async ({
    page,
    signInAs,
    request,
  }) => {
    const people = new PeoplePage(page);
    const token = await signInAs('it-admin');
    await controlPeople(request, token, { op: 'fail', mode: 'down' });
    const response = await people.openPerson(FIXTURES.plain);
    expect(response?.status()).toBe(HTTP_OK);
    await expect(people.main.getByText('We could not reach the server')).toBeVisible();
    await expectSound(people, page);
    await controlPeople(request, token, { op: 'fail', mode: null });
    await people.button('Try again').click();
    await expect(people.heading('Grace Mbeki')).toBeVisible();
  });
});

test.describe('people who may only look', () => {
  test('a manager sees a person, read-only, and the page does not look broken', async ({
    page,
    signInAs,
  }) => {
    const people = new PeoplePage(page);
    await signInAs('manager');
    await people.openList('?q=haddad');
    await people.person('Farid Haddad').click();
    await expect(people.heading('Farid Haddad')).toBeVisible();
    await expect(people.main.getByText(READ_ONLY)).toBeVisible();
    await expect(people.main.getByRole('button')).toHaveCount(0);
    await expect(people.main.getByRole('switch')).toHaveCount(0);
    const roles = people.section('Roles');
    await expect(roles.getByText('Creator')).toBeVisible();
    await expect(roles.getByText('Can manage courses.')).toBeVisible();
    await expectSound(people, page);
  });

  test('a role this version does not know is listed as text', async ({ page, signInAs }) => {
    const people = new PeoplePage(page);
    await signInAs('manager');
    await people.openPerson(PEOPLE['newer-api'].id);
    await expect(people.heading(PEOPLE['newer-api'].email)).toBeVisible();
    const roles = people.section('Roles');
    await expect(roles.getByText('librarian')).toBeVisible();
    await expect(
      roles.getByText('This version of the admin area does not know this role.'),
    ).toBeVisible();
    await expectSound(people, page);
  });

  test('a person with no admin access sees no person', async ({ page, signInAs }) => {
    await signInAs('learner');
    const response = await page.goto(`/admin/people/${FIXTURES.plain}`);
    expect(response?.status()).toBe(HTTP_OK);
    await expect(
      page.getByRole('heading', { level: 1, name: 'You do not have admin access' }),
    ).toBeVisible();
    await expect(page.getByText('Grace Mbeki')).toHaveCount(0);
    await expectNoA11yViolations(page);
  });
});

test('the longest name and email fit the narrowest phone', async ({ page, signInAs }) => {
  const people = new PeoplePage(page);
  await signInAs('it-admin');
  await people.openPerson(FIXTURES.longName);
  await expect(people.section('Details')).toBeVisible();
  await expectSound(people, page);
  await page.setViewportSize(NARROWEST);
  await expectNoHorizontalOverflow(page);
});

test('the longest name and email fit the list, at any width', async ({ page, signInAs }) => {
  const people = new PeoplePage(page);
  await signInAs('it-admin');
  await people.openList('?q=wolfe');
  await expect(people.people).toHaveCount(1);
  await expectSound(people, page);
  await page.setViewportSize(NARROWEST);
  await expect(people.people).toHaveCount(1);
  await expectNoHorizontalOverflow(page);
});
