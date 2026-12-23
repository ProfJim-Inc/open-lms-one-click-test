import { expect, test } from '../../../fixtures/test';
import { expectNoA11yViolations } from '../../../helpers/a11y';
import { expectNoHorizontalOverflow } from '../../../helpers/layout';
import { controlPeople, CURSOR_PAST_THE_END, peopleRequests } from '../../../helpers/people-api';
import { expectTouchTarget } from '../../../helpers/targets';
import { BROKEN_REQUEST_ID } from '../../../mock-api/personas';
import { PeoplePage } from '../../../pages/people-page';

const HTTP_OK = 200;
const PAGE_SIZE = 50;
const TITLE = 'Your people';
// The mock API puts this in every error message; the page must never show an API's words.
const RAW_API_TEXT = 'must never reach the page';
// The mock holds a search for this text back, so a later search can overtake it.
const SLOW_SEARCH = 'tanaka';
const SLOW_MS = 1500;

async function expectSound(people: PeoplePage, page: Parameters<typeof expectNoA11yViolations>[0]) {
  await expectNoA11yViolations(page);
  await expectNoHorizontalOverflow(page);
  await expect(people.main.getByText(RAW_API_TEXT)).toHaveCount(0);
}

const hrefs = (people: PeoplePage): Promise<(string | null)[]> =>
  people.people.evaluateAll((links) => links.map((link) => link.getAttribute('href')));

test.describe('the people list', () => {
  test('an IT admin pages through everyone, and the address remembers where', async ({
    page,
    signInAs,
    isMobile,
  }) => {
    const people = new PeoplePage(page);
    await signInAs('it-admin');
    const response = await people.openList();
    expect(response?.status()).toBe(HTTP_OK);

    await test.step('the first page shows one page of people, in name order', async () => {
      await expect(people.heading(TITLE)).toBeVisible();
      await expect(people.people).toHaveCount(PAGE_SIZE);
      await expect(people.people.first()).toHaveText(/Aiko Eze/);
      await expect(people.main.getByText('50 people on this page')).toBeVisible();
      await expect(people.pageButton('Previous')).toBeDisabled();
      await expectSound(people, page);
    });

    await test.step('every control is big enough for a thumb', async () => {
      if (!isMobile) {
        return;
      }
      await expectTouchTarget(people.search, 'search');
      await expectTouchTarget(people.statusFilter, 'status filter');
      await expectTouchTarget(people.roleSelect, 'role filter');
      await expectTouchTarget(people.inviteButton, 'invite people');
      await expectTouchTarget(people.people.first(), 'a person');
      await expectTouchTarget(people.pageButton('Next'), 'next page');
    });

    await test.step('Next shows the following people and moves focus to them', async () => {
      await people.pageButton('Next').click();
      await expect(page).toHaveURL(/after=/);
      await expect(people.people.first()).not.toHaveText(/Aiko Eze/);
      await expect(people.results).toBeFocused();
      await expect(people.pageButton('Previous')).toBeEnabled();
    });

    await test.step('and they start in view, clear of the bar, not at the foot of the list', async () => {
      await expect(people.people.first()).toBeInViewport({ ratio: 1 });
      await people.people.first().click({ trial: true });
    });

    await test.step('a reload stays on the same page', async () => {
      const second = await people.people.first().getAttribute('href');
      await page.reload();
      await expect(people.people.first()).toHaveAttribute('href', second ?? '');
    });

    await test.step('Previous, then the browser Back and Forward, all land right', async () => {
      await people.pageButton('Previous').click();
      await expect(people.people.first()).toHaveText(/Aiko Eze/);
      await page.goBack();
      await expect(page).toHaveURL(/after=/);
      await expect(people.people.first()).not.toHaveText(/Aiko Eze/);
      await page.goForward();
      await expect(people.people.first()).toHaveText(/Aiko Eze/);
    });

    await test.step('the last page has no Next', async () => {
      await people.pageButton('Next').click();
      await expect(page).toHaveURL(/after=/);
      await people.pageButton('Next').click();
      await expect(people.pageButton('Next')).toBeDisabled();
      await expect(people.people).not.toHaveCount(PAGE_SIZE);
      await expectSound(people, page);
    });
  });

  test('search and filters are in the address, so a link shows the same people', async ({
    page,
    signInAs,
    context,
  }) => {
    const people = new PeoplePage(page);
    await signInAs('it-admin');
    await people.openList();

    await test.step('typing a name searches without pressing anything', async () => {
      await people.search.fill('sato');
      await expect(page).toHaveURL(/\?q=sato$/);
      await expect(people.people).toHaveCount(13);
      await expect(people.search).toBeFocused();
    });

    await test.step('a filter narrows it and starts at the first page', async () => {
      await people.statusFilter.click();
      await people.option('Added').click();
      await expect(page).toHaveURL(/q=sato&status=invited$/);
      await expect(people.people).not.toHaveCount(13);
      await expectSound(people, page);
    });

    await test.step('the same address in a new tab shows the same people', async () => {
      const shown = await hrefs(people);
      const other = await context.newPage();
      await other.goto(page.url());
      const copy = new PeoplePage(other);
      await expect(copy.search).toHaveValue('sato');
      await expect.poll(() => hrefs(copy)).toEqual(shown);
      await other.close();
    });

    await test.step('Back undoes the filter and the field follows', async () => {
      await page.goBack();
      await expect(page).toHaveURL(/\?q=sato$/);
      await expect(people.people).toHaveCount(13);
      await expect(people.search).toHaveValue('sato');
    });

    await test.step('one or two letters wait for Enter', async () => {
      await people.search.fill('em');
      await expect(page).toHaveURL(/\?q=sato$/);
      await people.search.press('Enter');
      await expect(page).toHaveURL(/\?q=em$/);
    });

    await test.step('a search nobody matches says so and offers a way out', async () => {
      await people.search.fill('nobody-by-this-name');
      await expect(
        people.main.getByText('No one matches that search', { exact: true }),
      ).toBeVisible();
      await expectSound(people, page);
      await people.link('Clear search and filters').click();
      await expect(page).toHaveURL(/\/admin\/people$/);
      await expect(people.people).toHaveCount(PAGE_SIZE);
      await expect(people.search).toHaveValue('');
    });
  });

  test('a slow answer to an old search never replaces a newer one', async ({
    page,
    signInAs,
    request,
  }) => {
    const people = new PeoplePage(page);
    const token = await signInAs('it-admin');
    await controlPeople(request, token, { op: 'slow', q: SLOW_SEARCH, ms: SLOW_MS });
    await people.openList();

    await people.search.fill(SLOW_SEARCH);
    await expect
      .poll(async () => (await peopleRequests(request, token)).join(' '))
      .toContain(`q=${SLOW_SEARCH}`);
    await people.search.fill('sato');
    await expect(page).toHaveURL(/\?q=sato$/);
    await expect(people.people.first()).toHaveText(/Sato/);

    // Longer than the slow answer takes: it has arrived by now and must have been dropped.
    await page.waitForTimeout(SLOW_MS + 500);
    await expect(page).toHaveURL(/\?q=sato$/);
    await expect(people.search).toHaveValue('sato');
    await expect(people.results.getByText('Tanaka')).toHaveCount(0);
    await expect(people.people).toHaveCount(13);
  });

  test('a filter chosen while a search is on its way keeps the search', async ({
    page,
    signInAs,
    request,
  }) => {
    const people = new PeoplePage(page);
    const token = await signInAs('it-admin');
    await controlPeople(request, token, { op: 'slow', q: SLOW_SEARCH, ms: SLOW_MS });
    await people.openList();
    await people.search.fill(SLOW_SEARCH);
    await expect
      .poll(async () => (await peopleRequests(request, token)).join(' '))
      .toContain(`q=${SLOW_SEARCH}`);
    await people.statusFilter.click();
    await people.option('Active').click();
    await expect(page).toHaveURL(new RegExp(`\\?q=${SLOW_SEARCH}&status=active$`));
    await expect(people.search).toHaveValue(SLOW_SEARCH);
    await expect(people.people.first()).toHaveText(/Tanaka/);
  });

  test('a search with a tab in it, typed into the address, says it could not be run', async ({
    page,
    signInAs,
  }) => {
    const people = new PeoplePage(page);
    await signInAs('it-admin');
    await people.openList('?q=Ann%09Smith');
    await expect(people.main.getByText(/That search could not be run/)).toBeVisible();
    await expect(people.people).toHaveCount(PAGE_SIZE);
    await expect(page).toHaveURL(/\/admin\/people$/);
    await expectSound(people, page);
  });

  test('a page link that no longer works falls back to the first page', async ({
    page,
    signInAs,
  }) => {
    const people = new PeoplePage(page);
    await signInAs('it-admin');
    const response = await people.openList('?q=sato&after=not-a-page');
    expect(response?.status()).toBe(HTTP_OK);
    await expect(people.main.getByText(/That page link no longer works/)).toBeVisible();
    await expect(people.people).toHaveCount(13);
    await expect(page).toHaveURL(/\?q=sato$/);
    await expectSound(people, page);
  });

  test('a page past the end offers the first page', async ({ page, signInAs }) => {
    const people = new PeoplePage(page);
    await signInAs('it-admin');
    await people.openList(`?after=${CURSOR_PAST_THE_END}`);
    await expect(people.main.getByText('No more people')).toBeVisible();
    await expectSound(people, page);
    await people.link('Go to the first page').click();
    await expect(people.people).toHaveCount(PAGE_SIZE);
  });

  test('when the API fails, the page says how and recovers on "Try again"', async ({
    page,
    signInAs,
    request,
  }) => {
    const people = new PeoplePage(page);
    const token = await signInAs('it-admin');

    await test.step('the API cannot be reached', async () => {
      await controlPeople(request, token, { op: 'fail', mode: 'down' });
      const response = await people.openList();
      expect(response?.status()).toBe(HTTP_OK);
      await expect(people.heading(TITLE)).toBeVisible();
      await expect(people.main.getByText('We could not reach the server')).toBeVisible();
      await expect(people.search).toBeVisible();
      await expectSound(people, page);
    });

    await test.step('"Try again" shows the people once it is back', async () => {
      await controlPeople(request, token, { op: 'fail', mode: null });
      await people.button('Try again').click();
      await expect(people.people).toHaveCount(PAGE_SIZE);
    });

    await test.step('an unexpected answer shows a reference, never the error', async () => {
      await controlPeople(request, token, { op: 'fail', mode: 'broken' });
      await page.reload();
      await expect(people.main.getByText('Something went wrong')).toBeVisible();
      await expect(people.main.getByText(BROKEN_REQUEST_ID)).toBeVisible();
      await expectSound(people, page);
    });

    await test.step('access taken away while the page was open', async () => {
      await controlPeople(request, token, { op: 'fail', mode: 'forbidden' });
      await page.reload();
      await expect(people.main.getByText('You can no longer see people')).toBeVisible();
      await expect(people.search).toHaveCount(0);
      await expectSound(people, page);
    });
  });

  test('with nobody added yet there is nothing to search, and one way to start', async ({
    page,
    signInAs,
    request,
  }) => {
    const people = new PeoplePage(page);
    const token = await signInAs('it-admin');
    await controlPeople(request, token, { op: 'clear' });
    await people.openList();
    await expect(people.main.getByText('No people yet')).toBeVisible();
    await expect(people.search).toHaveCount(0);
    await expect(people.inviteButton).toHaveCount(1);
    await expectSound(people, page);
  });

  test('a manager can read the list but is offered nothing that changes it', async ({
    page,
    signInAs,
  }) => {
    const people = new PeoplePage(page);
    await signInAs('manager');
    await people.openList();
    await expect(people.people).toHaveCount(PAGE_SIZE);
    await expect(people.inviteButton).toHaveCount(0);
    await expectSound(people, page);

    await test.step('the add page, typed by hand, is refused', async () => {
      const response = await people.openAdd();
      expect(response?.status()).toBe(HTTP_OK);
      await expect(people.heading('You do not have access to this page')).toBeVisible();
      await expect(people.main.getByRole('textbox')).toHaveCount(0);
      await expectSound(people, page);
    });
  });

  for (const path of ['/admin/people', '/admin/people/new']) {
    test(`a person with no admin access sees none of ${path}`, async ({ page, signInAs }) => {
      await signInAs('learner');
      const response = await page.goto(path);
      expect(response?.status()).toBe(HTTP_OK);
      await expect(
        page.getByRole('heading', { level: 1, name: 'You do not have admin access' }),
      ).toBeVisible();
      await expect(page.getByRole('searchbox')).toHaveCount(0);
      await expect(page.getByRole('textbox')).toHaveCount(0);
      await expectNoA11yViolations(page);
    });
  }
});
