import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { AnchorHTMLAttributes, JSX } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { seriousAxeViolations } from '../../../../test/axe';
import { EXAMPLE_AUDIT_TIMEOUT_MS, auditExampleSet } from '../../../../test/examples';
import { renderMaker } from '../../../../test/render';
import { stubViewport } from '../../../../test/viewport';
import { ShellAccount } from '../../ShellAccount';
import { AppShell } from '../AppShell';
import { appShellExamples } from '../AppShell.examples';
import type { AppShellProps } from '../AppShell.types';
import { EXAMPLE_NAV } from '../appShellExampleData';

function renderShell(props: Partial<AppShellProps> = {}) {
  return renderMaker(
    <AppShell
      nav={EXAMPLE_NAV}
      activeKey="sessions"
      brand={<a href="#home">Brand</a>}
      title="Riverside Learning"
      search={<input aria-label="Search" />}
      actions={<button type="button">Invite</button>}
      account={<ShellAccount name="Sam Adeyemi" role="Admin" />}
      {...props}
    >
      <p>Page body</p>
    </AppShell>,
  );
}

const primaryNav = () => screen.getByRole('navigation', { name: 'Primary' });

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('AppShell landmarks', () => {
  it('has a banner, a named primary nav and a main holding the page', () => {
    renderShell({ navMode: 'full' });
    expect(screen.getByRole('banner')).toBeInTheDocument();
    expect(primaryNav()).toBeInTheDocument();
    expect(within(screen.getByRole('main')).getByText('Page body')).toBeInTheDocument();
  });

  it('fills the topbar slots: title, search, actions and account', () => {
    renderShell({ navMode: 'full' });
    const banner = within(screen.getByRole('banner'));
    expect(banner.getByText('Riverside Learning')).toBeInTheDocument();
    expect(banner.getByRole('textbox', { name: 'Search' })).toBeInTheDocument();
    expect(banner.getByRole('button', { name: 'Invite' })).toBeInTheDocument();
    expect(banner.getByText('Sam Adeyemi')).toBeVisible();
  });

  it('drops the empty desktop topbar but keeps the brand in the sidebar', () => {
    renderMaker(
      <AppShell nav={EXAMPLE_NAV} navMode="full" brand={<a href="#home">Brand</a>}>
        <p>Body</p>
      </AppShell>,
    );
    expect(screen.queryByRole('banner')).toBeNull();
    expect(screen.getByRole('link', { name: 'Brand' })).toBeInTheDocument();
  });

  // REGRESSION GUARD: on the 5 s default this audit times out on CI, and the audit left running then
  // fails the nav and skip-link tests after it.
  it(
    'has no serious axe violations in a full shell or its examples',
    async () => {
      const { container } = renderShell({ navMode: 'full' });
      expect(await seriousAxeViolations(container)).toEqual([]);
      expect(await auditExampleSet(appShellExamples)).toEqual([]);
    },
    EXAMPLE_AUDIT_TIMEOUT_MS,
  );
});

describe('AppShell nav', () => {
  it('marks only the active item with aria-current="page"', () => {
    renderShell({ navMode: 'full' });
    const current = within(primaryNav()).getByRole('link', { name: /Sessions/ });
    expect(current).toHaveAttribute('aria-current', 'page');
    expect(current).toHaveAttribute('href', '#sessions');
    const others = within(primaryNav())
      .getAllByRole('link')
      .filter((link) => link !== current);
    others.forEach((link) => expect(link).not.toHaveAttribute('aria-current'));
  });

  it('names groups by their eyebrow and speaks the count label', () => {
    renderShell({ navMode: 'full' });
    expect(screen.getByRole('list', { name: 'Workspace' })).toBeInTheDocument();
    expect(screen.getByRole('list', { name: 'Admin' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Sessions , 6 to review' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Billing 3' })).toBeInTheDocument();
  });

  it('draws a decorative review dot and speaks its label', () => {
    const nav = [
      {
        key: 'g',
        items: [
          { key: 's', label: 'Sessions', href: '/s', icon: null, dot: 'Has items to review' },
        ],
      },
    ];
    const { container } = renderShell({ nav, navMode: 'compact' });
    expect(
      screen.getByRole('link', { name: 'Sessions , Has items to review' }),
    ).toBeInTheDocument();
    expect(container.querySelector('[data-nav-dot]')).toHaveAttribute('aria-hidden', 'true');
  });

  it('routes links through a custom link component and runs onClick', async () => {
    const onClick = vi.fn((event: { preventDefault: () => void }) => event.preventDefault());
    function RouterLink(props: AnchorHTMLAttributes<HTMLAnchorElement>): JSX.Element {
      return <a {...props} data-router="yes" />;
    }
    const nav = [
      { key: 'g', items: [{ key: 'a', label: 'Alpha', href: '/a', icon: null, onClick }] },
    ];
    renderShell({ nav, linkComponent: RouterLink, navMode: 'full' });
    const link = screen.getByRole('link', { name: 'Alpha' });
    expect(link).toHaveAttribute('data-router', 'yes');
    await userEvent.click(link);
    expect(onClick).toHaveBeenCalledTimes(1);
  });
});

describe('AppShell layout', () => {
  it.each([
    [1440, 'full'],
    [1366, 'rail'],
    [1080, 'rail'],
    [760, 'rail'],
    [759, 'phone'],
    [375, 'phone'],
  ])('at %ipx wide it draws the %s layout', (width, layout) => {
    stubViewport(width);
    const { container } = renderShell();
    expect(container.firstElementChild).toHaveAttribute('data-layout', layout);
  });

  it('collapses to the icon rail on laptop: labels kept, group names spoken only', () => {
    stubViewport(1366);
    renderShell();
    expect(primaryNav()).toHaveAttribute('data-layout', 'rail');
    expect(within(primaryNav()).getByRole('link', { name: 'Overview' })).toBeVisible();
    const eyebrow = within(primaryNav()).getByText('Workspace');
    expect(eyebrow).toHaveStyle({ position: 'absolute', width: '1px', height: '1px' });
    expect(screen.getByRole('list', { name: 'Workspace' })).toBeInTheDocument();
  });

  it('shows group eyebrows in the full sidebar', () => {
    stubViewport(1440);
    renderShell();
    expect(primaryNav()).toHaveAttribute('data-layout', 'full');
    expect(within(primaryNav()).getByText('Workspace')).not.toHaveStyle({ width: '1px' });
  });

  it('a forced navMode wins over the viewport', () => {
    stubViewport(375);
    const { container } = renderShell({ navMode: 'rail' });
    expect(container.firstElementChild).toHaveAttribute('data-layout', 'rail');
    expect(primaryNav()).toBeInTheDocument();
  });

  it('takes a frame height for the sidebar', () => {
    const { container } = renderShell({ navMode: 'full', height: '560px' });
    const root = container.firstElementChild as HTMLElement;
    expect(root.style.getPropertyValue('--maker-shell-height')).toBe('560px');
  });

  it('turns a numeric frame height into pixels', () => {
    const { container } = renderShell({ navMode: 'full', height: 560 });
    const root = container.firstElementChild as HTMLElement;
    expect(root.style.getPropertyValue('--maker-shell-height')).toBe('560px');
  });
});

// Emotion's rules for one element's classes, so pseudo-class styles can be checked.
function rulesFor(element: Element): string {
  const css = Array.from(document.querySelectorAll('style'))
    .map((tag) => tag.textContent ?? '')
    .join('');
  const classes = Array.from(element.classList);
  return css
    .split('}')
    .filter((rule) => classes.some((name) => rule.includes(`.${name}`)))
    .join('}');
}

describe('AppShell skip link', () => {
  it('stays visually hidden until focused, wherever the shell sits', () => {
    renderShell({ navMode: 'full' });
    const skip = screen.getByRole('link', { name: 'Skip to content' });
    expect(skip).toHaveStyle({ position: 'absolute', width: '1px', height: '1px' });
    expect(skip.style.transform).toBe('');
    expect(rulesFor(skip)).toMatch(/:focus\{[^}]*width:auto/);
  });

  it('gives main a focus ring when the skip link lands on it', () => {
    renderShell({ navMode: 'full' });
    const rules = rulesFor(screen.getByRole('main'));
    expect(rules).toMatch(/:focus-visible\{[^}]*outline:2px solid/);
  });

  it('is the first tab stop and moves focus to main', async () => {
    const user = userEvent.setup();
    renderShell({ navMode: 'full', mainId: 'page-main' });
    await user.tab();
    const skip = screen.getByRole('link', { name: 'Skip to content' });
    expect(skip).toHaveFocus();
    expect(skip).toHaveAttribute('href', '#page-main');
    await user.keyboard('{Enter}');
    expect(screen.getByRole('main')).toHaveFocus();
    expect(screen.getByRole('main')).toHaveAttribute('id', 'page-main');
  });

  it('takes translated labels', () => {
    renderShell({ navMode: 'full', labels: { skip: 'Saltar al contenido', nav: 'Principal' } });
    expect(screen.getByRole('link', { name: 'Saltar al contenido' })).toBeInTheDocument();
    expect(screen.getByRole('navigation', { name: 'Principal' })).toBeInTheDocument();
  });
});
