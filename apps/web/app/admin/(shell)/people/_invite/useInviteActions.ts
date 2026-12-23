'use client';

import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';
import * as C from '../_copy/invites';
import { askCancel } from './cancel-outcome';
import { askResend } from './resend-outcome';

/** A person who holds an invite, as far as these actions need to know them. */
export interface Invitee {
  id: string;
  name: string | null;
  email: string;
  /** They hold an invite, so sending is sending again: the link they had stops working. */
  invited: boolean;
}

/** How the last action ended, in a sentence. */
export interface InviteSaid {
  tone: 'done' | 'problem';
  text: string;
  /** The control that asked is about to go, so the focus comes to what was said. */
  takesFocus: boolean;
}

/** A new link to pass on by hand, because no mail went out. */
export interface NewLink {
  email: string;
  link: string;
  because: 'not_configured' | 'failed';
  /** The first link this person was given. */
  first: boolean;
}

interface Asked {
  /** Kept while the dialog closes, so its words do not change. */
  person: Invitee | null;
  open: boolean;
}

/** One request at a time: a second click lands before the first render that shows it as busy. */
function useOneAtATime() {
  const busy = useRef(false);
  const [pending, setPending] = useState<string | null>(null);
  const run = async <T>(id: string, ask: (id: string) => Promise<T>): Promise<T | null> => {
    if (busy.current) {
      return null;
    }
    busy.current = true;
    setPending(id);
    const outcome = await ask(id);
    busy.current = false;
    setPending(null);
    return outcome;
  };
  return { busy, pending, run };
}

function useSaid() {
  const router = useRouter();
  const [said, setSaid] = useState<InviteSaid | null>(null);
  const refuse = (outcome: { text: string; reload: boolean }): void => {
    setSaid({ tone: 'problem', text: outcome.text, takesFocus: false });
    if (outcome.reload) {
      router.refresh();
    }
  };
  const done = (text: string, takesFocus = false): void =>
    setSaid({ tone: 'done', text, takesFocus });
  return { said, refuse, done };
}

/** Sends an invite again or cancels it, one at a time, and keeps how it ended. */
export function useInviteActions() {
  const { busy, pending, run } = useOneAtATime();
  const { said, refuse, done } = useSaid();
  const [link, setLink] = useState<NewLink | null>(null);
  const [asked, setAsked] = useState<Asked>({ person: null, open: false });
  const close = (): void => setAsked((current) => ({ ...current, open: false }));
  /** Sends an invite: the first one, or a new one in place of the one they hold. */
  const resend = async (person: Invitee): Promise<void> => {
    const outcome = await run(person.id, askResend);
    if (outcome?.kind === 'sent') {
      done(person.invited ? C.resentCopy(person.email) : C.firstSentCopy(person.email));
    } else if (outcome?.kind === 'link') {
      const { link: made, because } = outcome;
      setLink({ email: person.email, link: made, because, first: !person.invited });
    } else if (outcome) {
      refuse(outcome);
    }
  };
  const cancel = async (): Promise<void> => {
    const { person } = asked;
    const outcome = person ? await run(person.id, askCancel) : null;
    close();
    if (person && outcome?.kind === 'cancelled') {
      // No invite, no menu and no card for it: what asked for this goes with the next read.
      done(C.cancelledCopy(person.email), true);
    } else if (outcome?.kind === 'said') {
      refuse(outcome);
    }
  };
  return {
    pending,
    said,
    link,
    asked,
    resend,
    cancel,
    askCancel: (person: Invitee) => setAsked({ person, open: !busy.current }),
    keep: close,
    closeLink: () => setLink(null),
  };
}

export type InviteActions = ReturnType<typeof useInviteActions>;

/** The actions for a list, and the same again only for a viewer they are offered to. */
export function useListInvites(offered: boolean | undefined) {
  const actions = useInviteActions();
  return { actions, offered: offered ? actions : null };
}
