import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { auditExampleSet } from '../../../../test/examples';
import { renderMaker } from '../../../../test/render';
import { InlineCode } from '../InlineCode';
import { inlineCodeExamples } from '../InlineCode.examples';
import { MONO_FONT } from '../InlineCode.styles';

describe('InlineCode', () => {
  it('renders a code element in the monospace stack', () => {
    renderMaker(<InlineCode>welcomeBackMessage</InlineCode>);
    const code = screen.getByText('welcomeBackMessage');
    expect(code.tagName).toBe('CODE');
    expect(getComputedStyle(code).fontFamily).toBe(MONO_FONT);
  });

  it('takes a larger size beside a heading', () => {
    renderMaker(
      <>
        <InlineCode>small</InlineCode>
        <InlineCode size="md">medium</InlineCode>
      </>,
    );
    const small = parseFloat(getComputedStyle(screen.getByText('small')).fontSize);
    const medium = parseFloat(getComputedStyle(screen.getByText('medium')).fontSize);
    expect(medium).toBeGreaterThan(small);
  });

  it('passes extra attributes through', () => {
    renderMaker(<InlineCode data-testid="key">k</InlineCode>);
    expect(screen.getByTestId('key')).toHaveTextContent('k');
  });

  it('examples sit in the Data group with no serious axe violations', async () => {
    expect(inlineCodeExamples.group).toBe('Data');
    expect(await auditExampleSet(inlineCodeExamples)).toEqual([]);
  });
});
