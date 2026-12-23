'use client';

import { MAX_SEARCH_LENGTH } from '@open-lms/contracts';
import { Button, Checkbox, Notice, SearchField } from '@open-lms/maker-ui';
import { useEffect, useRef, type JSX, type Ref } from 'react';
import type { Candidate } from '../_actions/enrol';
import { chosenText, ENROL_COPY as C, searchFailed } from './enrol-copy';
import * as S from './styles';
import { useCandidates, type Candidates } from './useCandidates';
import type { Enrolment } from './useEnrolment';

interface ChoosingProps {
  found: Candidates;
  enrolment: Enrolment;
}

interface PersonChoiceProps {
  person: Candidate;
  enrolment: Enrolment;
}

function PersonChoice({ person, enrolment }: PersonChoiceProps): JSX.Element {
  return (
    <li>
      <Checkbox
        row
        label={person.name}
        description={person.canEnrol ? person.email : `${person.email}. ${C.deactivated}`}
        checked={enrolment.chosen.has(person.id)}
        disabled={!person.canEnrol}
        onChange={(on) => enrolment.choose([person], on)}
      />
    </li>
  );
}

function Found({
  found,
  enrolment,
  at,
}: ChoosingProps & { at: Ref<HTMLUListElement> }): JSX.Element {
  if (found.failure) {
    const again = (
      <Button size="sm" variant="secondary" onClick={found.retry}>
        {C.retry}
      </Button>
    );
    return (
      <Notice tone="warning" role="alert" action={again}>
        {searchFailed(found.failure)}
      </Notice>
    );
  }
  if (!found.loading && found.people.length === 0) {
    return <S.Text role="status">{C.none}</S.Text>;
  }
  return (
    <S.People ref={at} tabIndex={-1} aria-label={C.people} aria-busy={found.loading || undefined}>
      {found.people.map((person) => (
        <PersonChoice key={person.id} person={person} enrolment={enrolment} />
      ))}
    </S.People>
  );
}

function ChoiceBar({ found, enrolment }: ChoosingProps): JSX.Element {
  const { chosen, choose, clear } = enrolment;
  const open = found.people.filter((person) => person.canEnrol);
  // Only people who are on screen: not those of a search that is still being answered.
  const canChoose = open.length > 0 && !found.loading && found.failure === null;
  return (
    <S.Bar>
      <S.Text role="status">{found.loading ? C.loading : chosenText(chosen.size)}</S.Text>
      <S.Choices>
        <Button
          size="sm"
          variant="tertiary"
          aria-disabled={canChoose ? undefined : true}
          onClick={() => (canChoose ? choose(open, true) : undefined)}
        >
          {C.chooseShown}
        </Button>
        <Button
          size="sm"
          variant="tertiary"
          aria-disabled={chosen.size === 0 || undefined}
          onClick={clear}
        >
          {C.clear}
        </Button>
      </S.Choices>
    </S.Bar>
  );
}

/** "Show more people" goes away with the last page, so focus moves to the list it was under. */
function useFocusOnLastPage(next: string | null) {
  const list = useRef<HTMLUListElement>(null);
  const before = useRef(next);
  useEffect(() => {
    if (before.current !== null && next === null && document.activeElement === document.body) {
      list.current?.focus();
    }
    before.current = next;
  }, [next]);
  return list;
}

/** Finding people and ticking them, across as many searches as it takes. */
export function ChoosePeople({ enrolment }: Pick<ChoosingProps, 'enrolment'>): JSX.Element {
  const found = useCandidates();
  const list = useFocusOnLastPage(found.next);
  return (
    <S.Stack>
      <SearchField
        aria-label={C.search}
        placeholder={C.search}
        size="md"
        maxLength={MAX_SEARCH_LENGTH}
        debounceMs={350}
        onChange={found.search}
      />
      <ChoiceBar found={found} enrolment={enrolment} />
      <Found found={found} enrolment={enrolment} at={list} />
      {found.next === null ? null : (
        <Button variant="secondary" loading={found.loading} onClick={found.more}>
          {C.more}
        </Button>
      )}
      <S.Text>{C.same}</S.Text>
    </S.Stack>
  );
}
