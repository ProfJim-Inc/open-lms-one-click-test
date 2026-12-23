import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { auditExampleSet } from '../../../../test/examples';
import { renderMaker } from '../../../../test/render';
import { initialsOf } from '../../../data/Avatar';
import { ShellAccount } from '../ShellAccount';
import { shellAccountExamples } from '../ShellAccount.examples';

describe('initialsOf', () => {
  it.each([
    ['Sam Adeyemi', 'SA'],
    ['priya', 'P'],
    ['  Ana  María  López ', 'AL'],
    ['', ''],
    ['𠮷田 太郎', '𠮷太'],
  ])('%j → %j', (name, initials) => {
    expect(initialsOf(name)).toBe(initials);
  });
});

describe('ShellAccount', () => {
  it('shows a decorative avatar with initials, the name and the role', () => {
    renderMaker(<ShellAccount name="Sam Adeyemi" role="Admin" />);
    expect(screen.getByText('SA')).toHaveAttribute('aria-hidden', 'true');
    expect(screen.getByText('Sam Adeyemi')).toBeVisible();
    expect(screen.getByText('Admin')).toBeVisible();
  });

  it('draws a custom avatar in place of the initials', () => {
    renderMaker(<ShellAccount name="Sam Adeyemi" avatar={<img src="/sam.png" alt="" />} />);
    expect(screen.queryByText('SA')).toBeNull();
    expect(document.querySelector('img')).toHaveAttribute('src', '/sam.png');
  });

  it('compact hides name and role visually only', () => {
    renderMaker(<ShellAccount name="Sam Adeyemi" role="Admin" compact />);
    expect(screen.getByText('Sam Adeyemi').parentElement).toHaveStyle({
      position: 'absolute',
      width: '1px',
    });
  });

  it('is not a control: no menu button until the account menu lands', () => {
    renderMaker(<ShellAccount name="Sam Adeyemi" role="Admin" />);
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('has no serious axe violations in its examples', async () => {
    expect(await auditExampleSet(shellAccountExamples)).toEqual([]);
  });
});
