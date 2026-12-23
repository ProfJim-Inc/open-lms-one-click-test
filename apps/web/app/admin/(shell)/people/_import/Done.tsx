'use client';

import type { ImportCheckResponse, ImportResponse } from '@open-lms/contracts';
import { Button, Notice } from '@open-lms/maker-ui';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, type JSX } from 'react';
import * as C from '../_copy/import';
import { PEOPLE_PATH } from '../_list/list-state';
import { AboutMarks, GetLeftOut } from './Checked';
import { CodeSteps } from './CodeSteps';
import * as S from './styles';

export interface DoneProps {
  check: ImportCheckResponse;
  result: ImportResponse;
  /** The answer never came, and a later check found everyone here. */
  found?: boolean;
  onAnother: () => void;
}

const differs = ({ counts }: ImportCheckResponse, result: ImportResponse): boolean =>
  counts.new !== result.added || counts.refused !== result.skipped;

/** What the import did, as the server counted it. */
export function Done({ check, result, found, onAnother }: DoneProps): JSX.Element {
  const router = useRouter();
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    title.current?.focus();
    // The lists kept for Back were made before these people were added.
    router.refresh();
  }, [router]);
  const rest = C.restCopy(result);
  return (
    <S.Panel>
      <S.Heading>
        <S.Title ref={title} tabIndex={-1}>
          {found ? C.hereTitle(result.added) : C.addedTitle(result.added)}
        </S.Title>
        {found ? <S.Soft>{C.HERE_ABOUT}</S.Soft> : null}
        {rest ? <S.Soft>{rest}</S.Soft> : null}
      </S.Heading>
      {differs(check, result) ? <Notice tone="warning">{C.CHANGED_MEANWHILE}</Notice> : null}
      {result.added > 0 ? (
        <CodeSteps check={check} found={found} signInCode={result.signInCode} />
      ) : null}
      {result.added > 0 ? <Notice tone="info">{C.INVITE_NEXT}</Notice> : null}
      <AboutMarks check={check} />
      <S.Buttons>
        <Button onClick={() => router.push(PEOPLE_PATH)}>{C.SEE_PEOPLE}</Button>
        {check.counts.refused > 0 ? (
          <GetLeftOut check={check} label={C.getLeftOut(check.counts.refused)} />
        ) : null}
        <Button variant="tertiary" onClick={onAnother}>
          {C.IMPORT_ANOTHER}
        </Button>
      </S.Buttons>
    </S.Panel>
  );
}
