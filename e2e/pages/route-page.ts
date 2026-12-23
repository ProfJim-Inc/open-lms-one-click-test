import { type Locator, type Page, type Response } from '@playwright/test';
import { type AppRoute } from './routes';

/** Page object for any app route: open it and find its main heading by role and name. */
export class RoutePage {
  constructor(
    private readonly page: Page,
    private readonly route: AppRoute,
  ) {}

  open(): Promise<Response | null> {
    return this.page.goto(this.route.path);
  }

  get mainHeading(): Locator {
    return this.page
      .getByRole('main')
      .getByRole('heading', { level: 1, name: this.route.heading, exact: true });
  }
}
