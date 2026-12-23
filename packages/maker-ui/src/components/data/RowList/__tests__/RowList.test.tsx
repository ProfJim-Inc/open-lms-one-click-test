import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { AnchorHTMLAttributes, JSX } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { seriousAxeViolations } from '../../../../test/axe';
import { renderMaker } from '../../../../test/render';
import { Lozenge } from '../../Lozenge';
import { RowList } from '../RowList';

describe('RowList', () => {
  it('lists every row with its title, caption, badge and value', () => {
    renderMaker(
      <RowList
        aria-label="Schools"
        items={[
          {
            key: 'a',
            title: 'Riverside Primary',
            caption: 'North · 41 learners',
            meter: 0.21,
            badge: <Lozenge tone="warning">Low</Lozenge>,
            value: '21%',
          },
          { key: 'b', title: 'Oak Middle', meter: 0.8, value: '80%' },
        ]}
      />,
    );
    const rows = within(screen.getByRole('list', { name: 'Schools' })).getAllByRole('listitem');
    expect(rows).toHaveLength(2);
    expect(rows[0]).toHaveTextContent('Riverside PrimaryNorth · 41 learnersLow21%');
    expect(screen.queryByRole('link')).toBeNull();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('draws the meter as a share, clamped to 0–100%', () => {
    const { container } = renderMaker(
      <RowList
        items={[
          { key: 'a', title: 'Half', meter: 0.5 },
          { key: 'b', title: 'Over', meter: 1.7 },
          { key: 'c', title: 'Under', meter: -1 },
        ]}
      />,
    );
    const fills = [...container.querySelectorAll('i')].map(
      (fill) => (fill as HTMLElement).style.width,
    );
    expect(fills).toEqual(['50%', '100%', '0%']);
  });

  it('wraps the badge and value under the title, and keeps the tile and chevron out of it', () => {
    renderMaker(
      <RowList items={[{ key: 'a', title: 'Oak Middle', icon: 'i', value: '80%', href: '#a' }]} />,
    );
    const main = screen.getByText('80%').parentElement as HTMLElement;
    expect(getComputedStyle(main).flexWrap).toBe('wrap');
    expect(main).toContainElement(screen.getByText('Oak Middle'));
    expect(main.previousElementSibling).toHaveTextContent('i');
    expect(main.nextElementSibling?.querySelector('svg')).not.toBeNull();
  });

  it('makes a row with href a link through the router component', () => {
    const RouterLink = (props: AnchorHTMLAttributes<HTMLAnchorElement>): JSX.Element => (
      <a data-router="" {...props} />
    );
    renderMaker(
      <RowList
        linkComponent={RouterLink}
        items={[{ key: 'r', title: '6 sessions need review', href: '/sessions?status=review' }]}
      />,
    );
    const link = screen.getByRole('link', { name: '6 sessions need review' });
    expect(link).toHaveAttribute('href', '/sessions?status=review');
    expect(link).toHaveAttribute('data-router');
  });

  it('makes a row with onClick a button', async () => {
    const onClick = vi.fn();
    renderMaker(<RowList items={[{ key: 'r', title: 'Open', onClick }]} />);
    await userEvent.click(screen.getByRole('button', { name: 'Open' }));
    expect(onClick).toHaveBeenCalledOnce();
  });

  it('has no serious axe issues', async () => {
    const { container } = renderMaker(
      <RowList
        aria-label="Attention"
        items={[
          {
            key: 'a',
            title: 'Payments past due',
            caption: 'Family subscriptions',
            icon: '£',
            iconTone: 'error',
            href: '#b',
          },
        ]}
      />,
    );
    expect(await seriousAxeViolations(container)).toEqual([]);
  });
});
