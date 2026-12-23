import { describe, expect, it } from 'vitest';
import { checkForm, EMPTY_FORM } from '../../_form/course-form';
import { FIELD_ERRORS } from '../../_form/form-copy';
import { stillWrong } from '../still-wrong';

const SHOWN = { title: FIELD_ERRORS.title, url: FIELD_ERRORS.url };
const check = (title: string, url: string) => checkForm({ ...EMPTY_FORM, title, url });

describe('the errors that are still true of what is typed', () => {
  it('are none once the form is right', () => {
    expect(stillWrong(SHOWN, check('Price talk', 'https://learn.example.org/a'))).toEqual({});
  });

  it('lose the one whose field was put right, and keep the other', () => {
    expect(stillWrong(SHOWN, check('Price talk', 'learn'))).toEqual({ url: FIELD_ERRORS.url });
  });

  it('keep the words that were shown, not the words of the new check', () => {
    const shown = { title: 'The server did not take this name.' };
    expect(stillWrong(shown, check('', ''))).toEqual(shown);
  });

  it('never gain an error that was not shown', () => {
    expect(stillWrong({}, check('', 'learn'))).toEqual({});
  });
});
