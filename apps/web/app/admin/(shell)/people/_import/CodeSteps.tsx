'use client';

import { Button, Notice } from '@open-lms/maker-ui';
import type { JSX } from 'react';
import * as C from '../_copy/import-code';
import { codeNews, stepRows, type CodeNews, type Imported, type Named } from './code-steps';
import { saveCsv } from './csv-file';
import * as S from './styles';

const FIRST = 10;

const nameOf = ({ name, email }: Named): string => (name === null ? email : `${name}, ${email}`);

const Names = ({ people }: { people: readonly Named[] }): JSX.Element => (
  <S.Names aria-label={C.NAMES_LABEL}>
    {people.map((person) => (
      <li key={person.email}>{nameOf(person)}</li>
    ))}
  </S.Names>
);

/** The names stand outside the alert, which would read out hundreds of them. */
function OneStep({ leftToDo, text, people, more }: CodeNews): JSX.Element {
  const rest = people.slice(FIRST);
  return (
    <S.Step>
      <Notice tone={leftToDo ? 'warning' : 'info'} role={leftToDo ? 'alert' : undefined}>
        {text}
      </Notice>
      {people.length > 0 ? <Names people={people.slice(0, FIRST)} /> : null}
      {rest.length > 0 ? (
        <details>
          <S.ShowRest>{C.showRest(rest.length)}</S.ShowRest>
          <Names people={rest} />
        </details>
      ) : null}
      {more > 0 ? <S.Soft>{C.moreSteps(more)}</S.Soft> : null}
    </S.Step>
  );
}

/** Whose new role may not work yet, and what is left to do for it. */
export function CodeSteps(imported: Imported): JSX.Element {
  const news = codeNews(imported);
  const named = news.some(({ people }) => people.length > 0);
  return (
    <>
      {news.map((one) => (
        <OneStep key={one.text} {...one} />
      ))}
      {named ? (
        <S.HeadingRow>
          <div>
            <S.Soft>{C.TOLD_ONCE}</S.Soft>
          </div>
          <Button variant="secondary" onClick={() => saveCsv(C.STEPS_FILE, stepRows(news))}>
            {C.GET_STEPS}
          </Button>
        </S.HeadingRow>
      ) : null}
    </>
  );
}
