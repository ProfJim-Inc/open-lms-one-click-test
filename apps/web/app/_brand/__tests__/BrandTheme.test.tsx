import { cleanup, fireEvent, screen } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { renderInTheme } from '../../../test/render';
import { BrandTheme } from '../BrandTheme';

afterEach(cleanup);

it('keeps what is on the page when the first look is published, and when it is taken away', () => {
  const page = <input aria-label="Notes" />;
  const { rerender } = renderInTheme(<BrandTheme look={null}>{page}</BrandTheme>);
  const field = screen.getByLabelText<HTMLInputElement>('Notes');
  fireEvent.change(field, { target: { value: 'kept' } });
  for (const look of [{ mainColor: '#7A1F2B', accentColor: '#C2410C' }, null]) {
    rerender(<BrandTheme look={look}>{page}</BrandTheme>);
    expect(screen.getByLabelText('Notes')).toBe(field);
    expect(field.value).toBe('kept');
  }
});
