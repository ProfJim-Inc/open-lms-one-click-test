import { describe, expect, it } from 'vitest';
import { auditExampleSet } from '../../../../test/examples';
import { renderMaker } from '../../../../test/render';
import { Meter } from '../Meter';
import { meterExamples } from '../Meter.examples';

const fillOf = (value: number): string | undefined => {
  const { container } = renderMaker(<Meter value={value} />);
  return container.querySelector<HTMLElement>('i')?.style.width;
};

describe('Meter', () => {
  it.each([
    [0, '0%'],
    [0.5, '50%'],
    [1, '100%'],
  ])('fills the share it is given (%s)', (value, width) => {
    expect(fillOf(value)).toBe(width);
  });

  it('never fills less than nothing or more than all of it', () => {
    expect([fillOf(-1), fillOf(7)]).toEqual(['0%', '100%']);
  });

  it('is hidden from assistive tech, as the words beside it say the same', () => {
    const { container } = renderMaker(<Meter value={0.5} />);
    expect(container.querySelector('span')?.getAttribute('aria-hidden')).toBe('true');
  });

  it('has examples that pass the checks', async () => {
    expect(await auditExampleSet(meterExamples)).toEqual([]);
  });
});
