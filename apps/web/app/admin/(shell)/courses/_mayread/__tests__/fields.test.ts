import { ContextField } from '@open-lms/contracts';
import { describe, expect, it } from 'vitest';
import { FIELD_COPY, NOTHING_SHARED, SENT_FIELDS, sharedText, toolFieldsIn } from '../fields';

describe('the words for what may be read', () => {
  it('says plainly when nothing is', () => {
    expect(sharedText([])).toBe(NOTHING_SHARED);
  });

  it('names the fields in one order, whatever order they were allowed in', () => {
    expect(sharedText(['skills', 'role'])).toBe('May read: job role, skills to work on');
  });

  it('has a name of its own for every field the API knows', () => {
    const labels = ContextField.options.map((field) => FIELD_COPY[field].label);
    expect(new Set(labels).size).toBe(ContextField.options.length);
  });

  it('keeps fields no launch sends apart, and only those already allowed', () => {
    expect(toolFieldsIn(['deals', 'role'])).toEqual(['deals']);
    expect(toolFieldsIn(SENT_FIELDS)).toEqual([]);
  });
});
