import { useRouter } from 'next/navigation';
import { useMemo, useRef, useState, type FormEvent, type RefObject } from 'react';
import { invitePeopleAction } from '../_actions/invite-actions';
import { INVITE_FIELDS, type InviteField } from '../_actions/invite-fields';
import type { SendResult, SentInvites } from '../_actions/invites';
import * as C from '../_copy/invites';
import { EMAIL_LIMIT, finishedPart, parseEmails, type ParsedEmails } from './parse-emails';
import { usePause } from './usePause';

/** The choice for "no role": every person can learn without one. */
export const LEARNER_VALUE = 'learner';

export interface Team {
  id: string;
  name: string;
}

type Errors = Partial<Record<InviteField, string>>;
interface FormState {
  errors: Errors;
  /** A problem that is not about one field. */
  problem: string | null;
}
/** How long the typing rests before the entry it stopped in is checked. */
export const TYPING_PAUSE_MS = 700;
const CLEAN: FormState = { errors: {}, problem: null };

type Sent = SendResult | { kind: 'not_sent' };
type NotSent = Exclude<Sent, { kind: 'sent' }>;

/** What is wrong with the addresses before anything is sent; null when they can go. */
export function emailsProblem(parsed: ParsedEmails): string | null {
  if (parsed.valid.length === 0) {
    return parsed.invalid.length > 0 ? C.NONE_VALID : C.NO_EMAILS;
  }
  const typed = parsed.valid.length + parsed.invalid.length;
  return parsed.tooMany ? C.tooManyCopy(typed - EMAIL_LIMIT) : null;
}

function stateOf(result: NotSent): FormState {
  if (result.kind === 'not_sent') {
    return { ...CLEAN, problem: C.NOT_SENT };
  }
  if (result.kind === 'invalid') {
    const wrong = INVITE_FIELDS.filter((field) => result.fields.includes(field));
    return { ...CLEAN, errors: Object.fromEntries(wrong.map((f) => [f, C.FIELD_COPY[f]])) };
  }
  if (result.reason === 'team_gone') {
    return { ...CLEAN, errors: { unitId: C.SEND_REFUSED.team_gone } };
  }
  return { ...CLEAN, problem: C.withReference(C.SEND_REFUSED[result.reason], result.requestId) };
}

async function send(input: unknown): Promise<Sent> {
  try {
    return await invitePeopleAction(input);
  } catch {
    return { kind: 'not_sent' };
  }
}

// The entries that are not addresses go too, so each gets its own line in the results.
const bodyOf = (parsed: ParsedEmails, role: string, team: Team | null) => ({
  emails: [...parsed.valid, ...parsed.invalid],
  role: role === LEARNER_VALUE ? null : role,
  unitId: team?.id ?? null,
});

/** What is wrong with the addresses as they are typed; an entry that is not finished is not called wrong. */
function useTypedCheck(text: string, parsed: ParsedEmails) {
  const rested = usePause(text, TYPING_PAUSE_MS);
  const wrong = useMemo(
    () => (rested ? parsed : parseEmails(finishedPart(text))).invalid,
    [rested, parsed, text],
  );
  const problem = text.trim() === '' ? null : emailsProblem(parsed);
  const unfinished = parsed.valid.length === 0 && wrong.length === 0;
  // Nothing here can be sent, so the button is off at once, also before the field says why.
  return { wrong, blocked: problem !== null, blockedWhy: unfinished ? null : problem };
}

export interface InviteFormOptions {
  field: RefObject<HTMLTextAreaElement | null>;
  onSent: (sent: SentInvites) => void;
}

/** What is typed and picked for an invite, and the one send it makes. */
export function useInviteForm({ field, onSent }: InviteFormOptions) {
  const router = useRouter();
  const busy = useRef(false);
  const [text, setText] = useState('');
  const [role, setRole] = useState(LEARNER_VALUE);
  const [team, setTeam] = useState<Team | null>(null);
  const [sending, setSending] = useState(false);
  const [state, setState] = useState<FormState>(CLEAN);
  const parsed = useMemo(() => parseEmails(text), [text]);
  const invite = async (): Promise<void> => {
    busy.current = true;
    setSending(true);
    setState(CLEAN);
    const result = await send(bodyOf(parsed, role, team));
    busy.current = false;
    setSending(false);
    if (result.kind === 'sent') {
      onSent(result);
      return;
    }
    setState(stateOf(result));
    if (result.kind === 'refused' && result.reason === 'signed_out') {
      router.refresh();
    }
  };
  const submit = (event: FormEvent): void => {
    event.preventDefault();
    const problem = emailsProblem(parsed);
    if (problem !== null) {
      setState({ ...CLEAN, errors: { emails: problem } });
      field.current?.focus();
    } else if (!busy.current) {
      // A second Enter or click lands before the first render that shows the button as busy.
      void invite();
    }
  };
  const check = useTypedCheck(text, parsed);
  return { text, setText, role, setRole, team, setTeam, parsed, check, sending, state, submit };
}

export type InviteForm = ReturnType<typeof useInviteForm>;
