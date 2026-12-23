'use client';

import { Lozenge, Notice } from '@open-lms/maker-ui';
import { useRouter } from 'next/navigation';
import {
  useId,
  useRef,
  useState,
  type Dispatch,
  type JSX,
  type RefObject,
  type SetStateAction,
} from 'react';
import { TouchButton, TouchCopyButton } from '../../../_ui/TouchButton';
import type { SentInvites } from '../_actions/invites';
import * as C from '../_copy/invites';
import { askResend } from './resend-outcome';
import {
  afterResend,
  hasLinks,
  mailNotSetUp,
  needsAccount,
  summaryOf,
  type ResultRow,
} from './result-rows';
import * as S from './styles';

type SetRows = Dispatch<SetStateAction<ResultRow[]>>;

/** Sending one line again: it changes its own line only. */
function useResend(setRows: SetRows) {
  const router = useRouter();
  const busy = useRef(false);
  const [pending, setPending] = useState<number | null>(null);
  const resend = async (index: number, personId: string): Promise<void> => {
    if (busy.current) {
      return;
    }
    busy.current = true;
    setPending(index);
    const outcome = await askResend(personId);
    busy.current = false;
    setPending(null);
    setRows((current) =>
      current.map((row, at) => (at === index ? afterResend(row, outcome) : row)),
    );
    if (outcome.kind === 'said' && outcome.reload) {
      router.refresh();
    }
  };
  return { pending, resend };
}

interface ResultLineProps {
  row: ResultRow;
  sending: boolean;
  /** Another line is being sent again; one at a time. */
  waiting: boolean;
  onResend: (personId: string) => void;
}

/** One address: what happened to it, and what can still be done. */
function ResultLine({ row, sending, waiting, onResend }: ResultLineProps): JSX.Element {
  const emailId = useId();
  const { label, tone } = C.ROW_COPY[row.status];
  const about = row.wayBack === null ? null : C.WAY_BACK[row.wayBack];
  const { link, personId } = row;
  return (
    <S.Row>
      <S.RowText>
        <S.RowEmail id={emailId}>{row.email}</S.RowEmail>
        {about ? <S.Quiet>{about}</S.Quiet> : null}
        {row.note ? <S.Quiet role="status">{row.note}</S.Quiet> : null}
      </S.RowText>
      <S.RowEnd>
        <Lozenge tone={tone}>{label}</Lozenge>
        {link === null ? null : (
          <TouchCopyButton
            size="sm"
            text={link}
            label={C.COPY_LINK}
            copiedLabel={C.LINK_COPIED}
            aria-describedby={emailId}
          />
        )}
        {personId === null ? null : (
          <TouchButton
            size="sm"
            variant="tertiary"
            loading={sending}
            busyLabel={C.RESENDING}
            aria-disabled={waiting || undefined}
            aria-describedby={emailId}
            onClick={() => onResend(personId)}
          >
            {C.RESEND}
          </TouchButton>
        )}
      </S.RowEnd>
    </S.Row>
  );
}

export interface InviteResultsProps {
  /** The answer to the send: each address, and whether the install made their sign-in accounts. */
  sent: SentInvites;
  /** The lines as they stand; the dialog holds them, to know if a link is still shown. */
  rows: readonly ResultRow[];
  setRows: SetRows;
  /** Takes focus when the results are shown, so they are read out. */
  heading: RefObject<HTMLHeadingElement | null>;
}

/** What happened to each address: a summary, then a line each. */
export function InviteResults(props: InviteResultsProps): JSX.Element {
  const { rows } = props;
  const { results, makesAccounts } = props.sent;
  const { pending, resend } = useResend(props.setRows);
  return (
    <S.Stack>
      <S.Summary ref={props.heading} tabIndex={-1}>
        {summaryOf(results)}
      </S.Summary>
      {needsAccount(results, makesAccounts) ? <S.Quiet>{C.NEEDS_ACCOUNT}</S.Quiet> : null}
      {hasLinks(rows) ? (
        <Notice tone="info">{mailNotSetUp(results) ? C.LINKS_NO_MAIL : C.KEEP_LINKS}</Notice>
      ) : null}
      <S.Rows aria-label={C.RESULTS_LIST}>
        {rows.map((row, index) => (
          <ResultLine
            key={row.email}
            row={row}
            sending={pending === index}
            waiting={pending !== null && pending !== index}
            onResend={(personId) => void resend(index, personId)}
          />
        ))}
      </S.Rows>
    </S.Stack>
  );
}
