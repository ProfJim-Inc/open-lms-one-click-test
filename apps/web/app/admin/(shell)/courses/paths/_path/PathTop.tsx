'use client';

import type { LearningPath } from '@open-lms/contracts';
import { Menu, Notice, type MenuEntry } from '@open-lms/maker-ui';
import { useRouter } from 'next/navigation';
import { useState, type JSX, type ReactNode } from 'react';
import { TopRow } from '../../_course/styles';
import { PathDialog } from '../_form/PathDialog';
import { DeletePath } from './DeletePath';
import { PATH_COPY as C } from './path-copy';
import * as S from './styles';

export interface PathTopProps {
  /** The breadcrumbs. */
  children: ReactNode;
  path: LearningPath;
  /** Somebody has the path, so it cannot be deleted. */
  isGiven: boolean;
  /** Whether this person can take the path from people themselves. */
  canAssign: boolean;
}

type Open = 'edit' | 'delete';

const entriesOf = (isGiven: boolean, open: (which: Open) => void): MenuEntry[] => [
  { id: 'edit', label: C.editDetails, onSelect: () => open('edit') },
  {
    id: 'delete',
    label: C.deletePath,
    danger: true,
    disabled: isGiven,
    hint: isGiven ? C.deleteGiven : undefined,
    onSelect: () => open('delete'),
  },
];

/** The page's top row: where the path is, and what is done with the path itself. */
export function PathTop({ children, path, isGiven, canAssign }: PathTopProps): JSX.Element {
  const router = useRouter();
  const [open, setOpen] = useState<Open | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const close = () => setOpen(null);
  return (
    <S.Top>
      <TopRow>
        {children}
        <Menu label={C.pathActions} items={entriesOf(isGiven, setOpen)} />
      </TopRow>
      <S.Problem role="alert">
        {problem ? <Notice tone="warning">{problem}</Notice> : null}
      </S.Problem>
      {open === 'edit' ? (
        <PathDialog
          path={{ id: path.id, title: path.title, description: path.description ?? '' }}
          onSaved={() => {
            close();
            router.refresh();
          }}
          onClose={close}
        />
      ) : null}
      <DeletePath
        path={path}
        canAssign={canAssign}
        open={open === 'delete'}
        onClose={close}
        onProblem={setProblem}
      />
    </S.Top>
  );
}
