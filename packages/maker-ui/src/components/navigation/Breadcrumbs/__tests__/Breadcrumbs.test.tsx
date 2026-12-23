import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { AnchorHTMLAttributes, JSX } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { auditExampleSet } from '../../../../test/examples';
import { renderMaker } from '../../../../test/render';
import { Breadcrumbs } from '../Breadcrumbs';
import { breadcrumbsExamples } from '../Breadcrumbs.examples';
import type { BreadcrumbItem } from '../Breadcrumbs.types';

const trail = (count: number): BreadcrumbItem[] =>
  Array.from({ length: count }, (_, i) => ({ label: `Level ${i + 1}`, href: `/l${i + 1}` }));

const crumbs = () => within(screen.getByRole('navigation')).getAllByRole('listitem');

describe('Breadcrumbs', () => {
  it('is a named nav list with the current page last', () => {
    renderMaker(<Breadcrumbs items={trail(3)} />);
    expect(screen.getByRole('navigation', { name: 'Breadcrumb' })).toBeInTheDocument();
    expect(crumbs()).toHaveLength(3);
    expect(screen.getByRole('link', { name: 'Level 1' })).toHaveAttribute('href', '/l1');
    const current = screen.getByText('Level 3');
    expect(current).toHaveAttribute('aria-current', 'page');
    expect(screen.queryByRole('link', { name: 'Level 3' })).toBeNull();
  });

  it('draws a decorative separator before every crumb but the first', () => {
    const { container } = renderMaker(<Breadcrumbs items={trail(3)} />);
    const separators = container.querySelectorAll(
      '[aria-hidden="true"] [data-icon="chevronRight"]',
    );
    expect(separators).toHaveLength(2);
  });

  it('renders buttons for onClick crumbs and plain text for inert ones', async () => {
    const onClick = vi.fn();
    renderMaker(
      <Breadcrumbs items={[{ label: 'Root', onClick }, { label: 'Inert' }, { label: 'Here' }]} />,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Root' }));
    expect(onClick).toHaveBeenCalledTimes(1);
    expect(screen.getByText('Inert').tagName).toBe('SPAN');
    expect(screen.getByText('Inert')).not.toHaveAttribute('aria-current');
  });

  it('keeps four crumbs whole and collapses five into first, …, last two', () => {
    const { rerender } = renderMaker(<Breadcrumbs items={trail(4)} />);
    expect(crumbs()).toHaveLength(4);
    rerender(<Breadcrumbs items={trail(6)} />);
    expect(crumbs().map((li) => li.textContent)).toEqual(['Level 1', '…', 'Level 5', 'Level 6']);
    expect(screen.getByRole('button', { name: 'Show 3 more' })).toBeInTheDocument();
  });

  it('reveals the middle from the keyboard and focuses the first revealed crumb', async () => {
    const user = userEvent.setup();
    renderMaker(<Breadcrumbs items={trail(6)} />);
    screen.getByRole('button', { name: 'Show 3 more' }).focus();
    await user.keyboard('{Enter}');
    expect(crumbs()).toHaveLength(6);
    expect(screen.getByRole('link', { name: 'Level 2' })).toHaveFocus();
  });

  it('truncates long names and keeps the full name as a title', () => {
    const label = 'A remarkably long folder name that will never fit';
    renderMaker(<Breadcrumbs items={[{ label, href: '/x' }, { label: 'Here' }]} />);
    const link = screen.getByRole('link', { name: label });
    expect(link).toHaveAttribute('title', label);
    expect(link).toHaveStyle({
      textOverflow: 'ellipsis',
      whiteSpace: 'nowrap',
      overflow: 'hidden',
    });
  });

  it('routes links through a custom link component', () => {
    function RouterLink(props: AnchorHTMLAttributes<HTMLAnchorElement>): JSX.Element {
      return <a {...props} data-router="yes" />;
    }
    renderMaker(
      <Breadcrumbs items={trail(2)} linkComponent={RouterLink} labels={{ nav: 'Path' }} />,
    );
    expect(screen.getByRole('link', { name: 'Level 1' })).toHaveAttribute('data-router', 'yes');
    expect(screen.getByRole('navigation', { name: 'Path' })).toBeInTheDocument();
  });

  it('has no serious axe violations in its examples', async () => {
    expect(await auditExampleSet(breadcrumbsExamples)).toEqual([]);
  });
});
