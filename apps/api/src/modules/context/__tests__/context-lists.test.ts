import { ContextField, ContextSource } from '@open-lms/contracts';
import { schema } from '@open-lms/db';
import { describe, expect, it } from 'vitest';

// The database cannot import contracts, so its CHECK lists are copies kept equal here.
describe('the database and the contracts', () => {
  it('know the same context fields', () => {
    expect(schema.CONTEXT_FIELDS).toEqual(ContextField.options);
  });

  it('know the same consent sources', () => {
    expect(schema.CONTEXT_SOURCES).toEqual(ContextSource.options);
  });
});
