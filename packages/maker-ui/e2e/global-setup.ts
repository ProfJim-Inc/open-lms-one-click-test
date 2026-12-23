import { chromium } from '@playwright/test';
import type { FullConfig } from '@playwright/test';

// Vite transforms and pre-bundles on the first request; warm it once so no spec pays for it.
export default async function warmPlayground(config: FullConfig): Promise<void> {
  const baseURL = config.projects[0]?.use.baseURL;
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ baseURL });
    await page.goto('/', { timeout: 120_000 });
    await page.getByRole('navigation', { name: 'Sections' }).waitFor({ timeout: 120_000 });
  } finally {
    await browser.close();
  }
}
