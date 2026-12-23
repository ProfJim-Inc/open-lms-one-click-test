import { screen } from '@testing-library/react';
import type { AnchorHTMLAttributes, JSX } from 'react';
import { describe, expect, it } from 'vitest';
import { renderMaker } from '../../../../test/render';
import { ShellLockup } from '../ShellLockup';

describe('ShellLockup', () => {
  it('is one link home, named by its label; the mark and word are decorative', () => {
    renderMaker(<ShellLockup href="/" label="Admin, go to overview" word="Admin" mark="◆" />);
    const link = screen.getByRole('link', { name: 'Admin, go to overview' });
    expect(link).toHaveAttribute('href', '/');
    expect(screen.getByText('Admin')).toHaveAttribute('aria-hidden', 'true');
  });

  it('renders through a router link component', () => {
    const RouterLink = (props: AnchorHTMLAttributes<HTMLAnchorElement>): JSX.Element => (
      <a data-router="" {...props} />
    );
    renderMaker(
      <ShellLockup href="/" label="Home" word="Admin" mark="◆" linkComponent={RouterLink} />,
    );
    expect(screen.getByRole('link', { name: 'Home' })).toHaveAttribute('data-router');
  });
});
