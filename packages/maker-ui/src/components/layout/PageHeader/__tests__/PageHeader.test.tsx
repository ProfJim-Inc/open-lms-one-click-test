import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { auditExampleSet } from '../../../../test/examples';
import { renderMaker } from '../../../../test/render';
import { makerTokens } from '../../../../theme';
import { Breadcrumbs, SegmentedTabs } from '../../../navigation';
import { PageHeader } from '../PageHeader';
import { pageHeaderExamples } from '../PageHeader.examples';

describe('PageHeader', () => {
  it('draws the title as the level-1 heading with its description', () => {
    renderMaker(<PageHeader title="Overview" description="This month at a glance." />);
    expect(screen.getByRole('heading', { level: 1, name: 'Overview' })).toBeInTheDocument();
    expect(screen.getByText('This month at a glance.').tagName).toBe('P');
  });

  it('draws the title in the primary ink over a small, secondary description', () => {
    renderMaker(<PageHeader title="Overview" description="This month at a glance." />);
    const { text } = makerTokens;
    expect(screen.getByRole('heading', { level: 1 })).toHaveStyle({ color: text.primary });
    expect(screen.getByText('This month at a glance.')).toHaveStyle({
      color: text.secondary,
      fontSize: '14px',
    });
  });

  it('sizes its title by the window alone, never by the page around it', () => {
    renderMaker(<PageHeader title="Overview" description="This month at a glance." />);
    const css = [...document.querySelectorAll('style')].map((sheet) => sheet.textContent).join('');
    expect(css).toContain('font-size:36px');
    expect(css).not.toContain('@container');
  });

  it('takes a lower heading level when nested', () => {
    renderMaker(<PageHeader title="Themes" headingLevel={2} />);
    expect(screen.getByRole('heading', { level: 2, name: 'Themes' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { level: 1 })).toBeNull();
  });

  it('places breadcrumbs above the title and tabs below it', () => {
    renderMaker(
      <PageHeader
        breadcrumbs={
          <Breadcrumbs items={[{ label: 'Settings', href: '/s' }, { label: 'Themes' }]} />
        }
        title="Themes"
        actions={<button type="button">New theme</button>}
        tabs={<SegmentedTabs aria-label="Views" items={[{ value: 'a', label: 'All' }]} />}
      />,
    );
    const crumbs = screen.getByRole('navigation', { name: 'Breadcrumb' });
    const heading = screen.getByRole('heading', { level: 1 });
    const tabs = screen.getByRole('tablist', { name: 'Views' });
    const order = (a: Node, b: Node) =>
      a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING;
    expect(order(crumbs, heading)).toBeTruthy();
    expect(order(heading, tabs)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'New theme' })).toBeInTheDocument();
  });

  it('wraps: the title row is a wrapping flex row', () => {
    renderMaker(<PageHeader title="People" actions={<button type="button">Invite</button>} />);
    const row = screen.getByRole('heading', { level: 1 }).parentElement?.parentElement;
    expect(row).toHaveStyle({ display: 'flex', flexWrap: 'wrap' });
  });

  it('renders no empty slots', () => {
    const { container } = renderMaker(<PageHeader title="Billing" />);
    expect(container.querySelectorAll('p')).toHaveLength(0);
    expect(container.firstElementChild?.children).toHaveLength(1);
  });

  it('keeps a numeric zero in its slots', () => {
    renderMaker(<PageHeader title={0} description={0} breadcrumbs={0} actions={0} tabs={0} />);
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('0');
    expect(screen.getAllByText('0')).toHaveLength(5);
  });

  it('has no serious axe violations in its examples', async () => {
    expect(await auditExampleSet(pageHeaderExamples)).toEqual([]);
  });
});
