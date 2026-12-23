import type { Page } from '@playwright/test';
import { expect, test } from '../../../fixtures/test';
import { expectNoA11yViolations } from '../../../helpers/a11y';
import { expectNoHorizontalOverflow } from '../../../helpers/layout';
import { controlPeople, peopleRequests } from '../../../helpers/people-api';
import { expectTouchTarget } from '../../../helpers/targets';
import { BROKEN_REQUEST_ID } from '../../../mock-api/personas';
import { PeoplePage } from '../../../pages/people-page';

// The mock API puts this in every error message; the page must never show an API's words.
const RAW_API_TEXT = 'must never reach the page';
const NAME = 'Aaron Abara';
const EMAIL = 'aaron.abara@example.org';

async function expectSound(people: PeoplePage, page: Page): Promise<void> {
  await expectNoA11yViolations(page);
  await expectNoHorizontalOverflow(page);
  await expect(people.main.getByText(RAW_API_TEXT)).toHaveCount(0);
}

const added = async (
  people: PeoplePage,
  token: string,
  request: Parameters<typeof peopleRequests>[0],
) => (await peopleRequests(request, token)).filter((line) => line === 'POST /people').length;

test.describe('adding a person', () => {
  test('an IT admin adds someone and finds them in the list straight away', async ({
    page,
    signInAs,
    isMobile,
  }) => {
    const people = new PeoplePage(page);
    await signInAs('it-admin');
    await people.openAdd();

    await test.step('the add page starts in the name field and says no email is sent', async () => {
      await expect(people.heading('Add a person')).toBeVisible();
      await expect(people.field('Name')).toBeFocused();
      await expect(people.main.getByText(/No invite is sent here/)).toBeVisible();
      await expectSound(people, page);
    });

    await test.step('every control is big enough for a thumb', async () => {
      if (!isMobile) {
        return;
      }
      await expectTouchTarget(people.field('Name'), 'name');
      await expectTouchTarget(people.field('Email'), 'email');
      await expectTouchTarget(people.button('Add person'), 'add person');
      await expectTouchTarget(people.link('Cancel'), 'cancel');
    });

    await test.step('an empty form marks both fields and goes to the first', async () => {
      await people.button('Add person').click();
      await expect(people.field('Name')).toHaveAttribute('aria-invalid', 'true');
      await expect(people.field('Email')).toHaveAttribute('aria-invalid', 'true');
      await expect(people.field('Name')).toBeFocused();
      await expectSound(people, page);
    });

    await test.step('a name and an email add the person and show their page', async () => {
      await people.field('Name').fill(NAME);
      await people.field('Email').fill('Aaron.Abara@Example.org');
      await people.field('Email').press('Enter');
      await expect(people.heading(NAME)).toBeVisible();
      await expect(people.main.getByText(/Added. No invite has been sent yet/)).toBeVisible();
      await expect(people.section('Details').getByText(EMAIL)).toBeVisible();
      await expect(people.section('Details').getByText('Has not signed in yet.')).toBeVisible();
      await expect(page).toHaveURL(/\/admin\/people\/[0-9a-f-]{36}$/);
      await expectSound(people, page);
    });

    await test.step('the "added" note is shown once, not again after a change and a reload', async () => {
      await people.role('Creator').click();
      await people.dialogButton('Give role').click();
      await expect(people.main.getByText(`${NAME} now has the Creator role.`)).toBeVisible();
      await expect(page).not.toHaveURL(/added=1/);
      await page.reload();
      await expect(people.heading(NAME)).toBeVisible();
      await expect(people.main.getByText(/Added. No invite has been sent yet/)).toHaveCount(0);
    });

    await test.step('the list has them without a reload', async () => {
      await people.link('People').click();
      await expect(people.people.first()).toHaveText(new RegExp(NAME));
    });
  });

  test('an email already in use is refused on the email field, with a way to that person', async ({
    page,
    signInAs,
  }) => {
    const people = new PeoplePage(page);
    await signInAs('admin');
    await people.openAdd();
    await people.field('Name').fill('Grace Again');
    await people.field('Email').fill('grace.mbeki@example.org');
    await people.button('Add person').click();
    await expect(people.main.getByText('Another person already uses this email.')).toBeVisible();
    await expect(people.field('Email')).toHaveAttribute('aria-invalid', 'true');
    await expect(people.field('Email')).toBeFocused();
    await expect(people.field('Name')).toHaveValue('Grace Again');
    await expectSound(people, page);

    await people.link('Find the person with this email').click();
    await expect(people.person('Grace Mbeki')).toBeVisible();
    await expect(people.people).toHaveCount(1);
  });

  test('a double click adds one person', async ({ page, signInAs, request }) => {
    const people = new PeoplePage(page);
    const token = await signInAs('it-admin');
    await people.openAdd();
    await people.field('Name').fill(NAME);
    await people.field('Email').fill(EMAIL);
    await people.button('Add person').dblclick();
    await expect(people.heading(NAME)).toBeVisible();
    expect(await added(people, token, request)).toBe(1);
  });

  test('when the API fails, the form says what is known and keeps what was typed', async ({
    page,
    signInAs,
    request,
  }) => {
    const people = new PeoplePage(page);
    const token = await signInAs('it-admin');
    await people.openAdd();
    await people.field('Name').fill(NAME);
    await people.field('Email').fill(EMAIL);

    await test.step('no answer: they may or may not have been added', async () => {
      await controlPeople(request, token, { op: 'fail', mode: 'down' });
      await people.button('Add person').click();
      await expect(people.alert).toContainText('may or may not have been added');
      await expect(people.field('Name')).toHaveValue(NAME);
      await expectSound(people, page);
    });

    await test.step('an unexpected answer: not added, with a reference', async () => {
      await controlPeople(request, token, { op: 'fail', mode: 'broken' });
      await people.button('Add person').click();
      await expect(people.alert).toContainText(`Reference: ${BROKEN_REQUEST_ID}`);
      await expectSound(people, page);
    });

    await test.step('permission taken away meanwhile: a plain no', async () => {
      await controlPeople(request, token, { op: 'fail', mode: 'forbidden' });
      await people.button('Add person').click();
      await expect(people.alert).toHaveText('You no longer have permission to add people.');
      await expectSound(people, page);
    });

    await test.step('once the API is back, the same form adds them', async () => {
      await controlPeople(request, token, { op: 'fail', mode: null });
      await people.button('Add person').click();
      await expect(people.heading(NAME)).toBeVisible();
    });
  });
});
