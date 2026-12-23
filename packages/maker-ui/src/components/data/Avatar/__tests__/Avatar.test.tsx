import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { auditExampleSet } from '../../../../test/examples';
import { renderMaker } from '../../../../test/render';
import { Avatar } from '../Avatar';
import { avatarExamples } from '../Avatar.examples';

describe('Avatar', () => {
  it('draws the initials of the first and last words of a name', () => {
    renderMaker(<Avatar name="Ana Maria Lopez" />);
    expect(screen.getByText('AL')).toBeInTheDocument();
  });

  it('draws one letter for an email', () => {
    renderMaker(<Avatar name="ben.carter@example.org" />);
    expect(screen.getByText('B')).toBeInTheDocument();
  });

  it('is hidden from screen readers, since the name is beside it', () => {
    renderMaker(<Avatar name="Asha Rao" />);
    expect(screen.getByText('AR')).toHaveAttribute('aria-hidden', 'true');
  });

  it('draws a picture instead when given one', () => {
    renderMaker(
      <Avatar name="Asha Rao" picture={<img alt="" src="data:," data-testid="face" />} />,
    );
    expect(screen.getByTestId('face')).toBeInTheDocument();
    expect(screen.queryByText('AR')).toBeNull();
  });

  it('examples sit in the Data group with no serious axe violations', async () => {
    expect(avatarExamples.group).toBe('Data');
    expect(await auditExampleSet(avatarExamples)).toEqual([]);
  });
});
