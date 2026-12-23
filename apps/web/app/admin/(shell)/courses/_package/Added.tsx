'use client';

import { ArrowRightIcon, InlineCode, Notice } from '@open-lms/maker-ui';
import { useEffect, useRef, type JSX } from 'react';
import { ActionLink } from '../../../_ui/parts';
import { coursePath } from '../_course/model';
import * as U from '../_upload/styles';
import { aboutPackage, PACKAGE_COPY as C, versionText } from './package-copy';
import type { AddedPackage } from './send';
import * as S from './styles';
import { sortWarnings } from './warnings';

/** What to know about a package that was added. */
export function WorthKnowing({ codes }: { codes: readonly string[] }): JSX.Element {
  const { told, rules, technical } = sortWarnings(codes);
  const lines = rules ? [...told, C.rules] : told;
  return (
    <>
      {lines.length > 0 ? (
        <Notice tone="warning">
          <b>{C.worthKnowing}</b>
          <S.Reasons>
            {lines.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </S.Reasons>
        </Notice>
      ) : null}
      {technical.length > 0 ? (
        <S.Technical>
          <summary>{C.technical}</summary>
          {C.technicalLead}
          <S.Reasons>
            {technical.map((code) => (
              <li key={code}>
                <InlineCode>{code}</InlineCode>
              </li>
            ))}
          </S.Reasons>
        </S.Technical>
      ) : null}
    </>
  );
}

/** The upload is over: what the course has now, what to know about it, and the way there. */
export function Added({ added }: { added: AddedPackage }): JSX.Element {
  const title = useRef<HTMLHeadingElement>(null);
  // The button that had focus is gone.
  useEffect(() => title.current?.focus(), []);
  return (
    <U.Body>
      <U.Title ref={title} tabIndex={-1}>
        {C.doneTitle}
      </U.Title>
      <U.FileName>{added.title}</U.FileName>
      <U.Soft>{aboutPackage(added)}</U.Soft>
      {added.version > 1 ? <U.Soft>{versionText(added.version)}</U.Soft> : null}
      <WorthKnowing codes={added.warnings} />
      <div>
        <ActionLink href={coursePath(added.courseId)}>
          {C.toCourse}
          <ArrowRightIcon />
        </ActionLink>
      </div>
    </U.Body>
  );
}
