'use client';

import type { Person } from '@open-lms/contracts';
import { ConfirmDialog, Lozenge, SectionCard } from '@open-lms/maker-ui';
import { useId, useState, type JSX } from 'react';
import { TouchButton } from '../../../_ui/TouchButton';
import { nameOf, STATUS_COPY } from '../_copy/people';
import { REASON_COPY } from '../_copy/reasons';
import { ActionMessage } from './ActionMessage';
import type { Abilities } from './rules';
import * as S from './styles';
import type { PersonChanges } from './usePersonChanges';

interface Ask {
  kind: 'deactivate' | 'reactivate';
  button: string;
  title: (name: string) => string;
  message: string;
}

const DEACTIVATE: Ask = {
  kind: 'deactivate',
  button: 'Deactivate',
  title: (name) => `Deactivate ${name}?`,
  message:
    'They will not be able to sign in. Their roles, progress and history are kept, and you can reactivate them at any time.',
};
const REACTIVATE: Ask = {
  kind: 'reactivate',
  button: 'Reactivate',
  title: (name) => `Reactivate ${name}?`,
  message: 'They will be able to sign in again, with the roles they had.',
};

export interface AccountSectionProps {
  person: Person;
  abilities: Pick<Abilities, 'canSetStatus' | 'deactivateBlocked'>;
  changes: PersonChanges;
}

interface StatusButtonProps {
  ask: Ask;
  blocked: boolean;
  busy: boolean;
  onAsk: () => void;
}

function StatusButton({ ask, blocked, busy, onAsk }: StatusButtonProps): JSX.Element {
  const reason = useId();
  return (
    <>
      <S.Buttons>
        <TouchButton
          variant="secondary"
          disabled={blocked}
          aria-disabled={busy || undefined}
          aria-describedby={blocked ? reason : undefined}
          onClick={onAsk}
        >
          {ask.button}
        </TouchButton>
      </S.Buttons>
      {blocked ? <S.Small id={reason}>{REASON_COPY.yourself}</S.Small> : null}
    </>
  );
}

function StatusLine({ person }: { person: Person }): JSX.Element {
  const { label, tone, meaning } = STATUS_COPY[person.status];
  return (
    <S.Inline>
      <Lozenge tone={tone}>{label}</Lozenge>
      <span>{meaning}</span>
    </S.Inline>
  );
}

/**
 * Whether the person can sign in. One button does both ways, so focus stays on it when
 * "Deactivate" turns into "Reactivate".
 */
export function AccountSection({ person, abilities, changes }: AccountSectionProps): JSX.Element {
  const ask = person.status === 'deactivated' ? REACTIVATE : DEACTIVATE;
  // What the open dialog asks; kept while it closes so its words do not flip.
  const [asked, setAsked] = useState({ ask, open: false });
  const busy = changes.pending !== null;
  const blocked = ask.kind === 'deactivate' && abilities.deactivateBlocked !== null;
  const close = (): void => setAsked((current) => ({ ...current, open: false }));
  const confirm = async (): Promise<void> => {
    await changes.run({ kind: asked.ask.kind });
    close();
  };
  return (
    <SectionCard title="Account" description="Whether this person can sign in.">
      <S.Stack>
        <StatusLine person={person} />
        {abilities.canSetStatus ? (
          <StatusButton
            ask={ask}
            blocked={blocked}
            busy={busy}
            onAsk={() => setAsked({ ask, open: !busy })}
          />
        ) : null}
        <ActionMessage changes={changes} place="account" />
      </S.Stack>
      <ConfirmDialog
        open={asked.open}
        tone={asked.ask.kind === 'deactivate' ? 'danger' : 'default'}
        title={asked.ask.title(nameOf({ name: person.displayName, email: person.email }))}
        message={asked.ask.message}
        confirmLabel={asked.ask.button}
        loading={busy}
        onClose={close}
        onConfirm={() => void confirm()}
      />
    </SectionCard>
  );
}
