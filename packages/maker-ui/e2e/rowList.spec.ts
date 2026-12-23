import { expect, test } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';
import { exampleCard, openGroup } from './helpers/playground';

const TITLE = 'Activity with times';
const rows = (page: Page) => exampleCard(page, 'RowList', TITLE).getByRole('listitem');

/** Text at 200%, as a browser's text-only zoom draws it: every font size doubles, boxes do not. */
async function doubleText(list: Locator): Promise<void> {
  await list.evaluate((root) => {
    const nodes = Array.from(root.querySelectorAll<HTMLElement>('*'));
    const sizes = nodes.map((node) => parseFloat(getComputedStyle(node).fontSize));
    nodes.forEach((node, index) => {
      node.style.fontSize = `${(sizes[index] ?? 0) * 2}px`;
    });
  });
}

/** Where a row's value sits against its title, measured on the drawn text. */
const layout = (row: Locator) =>
  row.evaluate((element) => {
    const box = (selector: string) => {
      const range = document.createRange();
      range.selectNodeContents(element.querySelector(selector) as Element);
      return range.getBoundingClientRect();
    };
    const [title, value, edge] = [
      box('b'),
      box('[data-row-value]'),
      element.getBoundingClientRect(),
    ];
    const apart = value.top >= title.bottom - 1 || value.left >= title.right - 1;
    return { apart, below: value.top >= title.bottom - 1, inside: value.right <= edge.right + 9 };
  });

test('at 320 wide and 200% text the value drops under the name', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await openGroup(page, 'Data');
  await doubleText(exampleCard(page, 'RowList', TITLE).getByRole('list'));
  await expect(rows(page)).toHaveCount(2);
  for (const row of await rows(page).all()) {
    expect(await layout(row)).toEqual({ apart: true, below: true, inside: true });
  }
});

test('with room for both the value stays beside the name', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openGroup(page, 'Data');
  await expect(rows(page)).toHaveCount(2);
  for (const row of await rows(page).all()) {
    expect(await layout(row)).toEqual({ apart: true, below: false, inside: true });
  }
});
