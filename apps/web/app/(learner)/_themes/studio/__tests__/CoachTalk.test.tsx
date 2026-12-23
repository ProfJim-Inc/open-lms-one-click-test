import { cleanup, fireEvent, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { navigation } from '../../../../../test/next-navigation';
import { renderInTheme } from '../../../../../test/render';
import type { Coach } from '../../../_home/model';
import { Home } from '../Home';
import { Shell } from '../Shell';

vi.mock(
  'next/navigation',
  async () => (await import('../../../../../test/next-navigation')).navigationMock,
);

const COACH: Coach = {
  name: 'Ada',
  image: 'https://images.example.org/ada.png',
  href: 'https://coach.example.org/i/1',
};
const brand = { logo: 'Open LMS', picture: null, owner: 'Open LMS' };

function open(path: string, coach: Coach | null): void {
  navigation.pathname = path;
  renderInTheme(
    <Shell
      person={{ name: 'Asha', hasAdminAccess: false }}
      brand={brand}
      look={null}
      background={null}
      signOutPath={null}
      coach={coach}
    >
      {path === '/' ? <Home home={{ coach, skills: [], courses: [] }} /> : <p>A lesson</p>}
    </Shell>,
  );
}
const ask = () => screen.getByRole('button', { name: 'Ask your coach' });
const sheet = () => screen.queryByRole('complementary', { name: 'Your coach' });

afterEach(cleanup);

describe('the coach as a tutor', () => {
  it('opens beside a lesson, and loads nothing before', () => {
    open('/courses/a', COACH);
    expect(screen.queryByTitle('Talk to Ada')).toBeNull();
    fireEvent.click(ask());
    const frame = screen.getByTitle('Talk to Ada');
    expect(frame.getAttribute('src')).toBe(COACH.href);
    expect(frame.getAttribute('allow')).toContain('microphone');
    expect(ask().getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByText('A lesson')).toBeTruthy();
    const tab = screen.getByRole('link', { name: 'New tab' });
    expect(tab.getAttribute('href')).toBe(COACH.href);
  });

  it('closes on Escape, and the focus goes back to its button', () => {
    open('/courses/a', COACH);
    ask().focus();
    fireEvent.click(ask());
    const close = screen.getByRole('button', { name: 'Close your coach' });
    expect(document.activeElement).toBe(close);
    fireEvent.keyDown(close, { key: 'Escape' });
    expect(sheet()).toBeNull();
    expect(document.activeElement).toBe(ask());
  });

  it('opens from the home too, which has no second button in the bar', () => {
    open('/', COACH);
    expect(screen.queryByRole('button', { name: 'Ask your coach' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Talk to your coach' }));
    expect(sheet()).toBeTruthy();
  });

  it('is nowhere without a coach', () => {
    open('/courses/a', null);
    expect(screen.queryByRole('button', { name: 'Ask your coach' })).toBeNull();
  });
});
