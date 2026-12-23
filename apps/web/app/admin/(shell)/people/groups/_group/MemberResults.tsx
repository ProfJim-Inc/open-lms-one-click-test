'use client';

import { Avatar, Lozenge, Table, type TableColumn } from '@open-lms/maker-ui';
import type { JSX } from 'react';
import * as S from '../../../../_list/styles';
import { TouchButton } from '../../../../_ui/TouchButton';
import { nameOf, STATUS_COPY, statusLine, statusNote } from '../../_copy/people';
import { personHref } from '../../_list/ListResults';
import { heldBy } from './held-by';
import type { MemberRow } from './load';
import { canRemove, type GroupAbilities } from './rules';
import { MemberRowItem, MembersRows, MembersTable, StatusNote } from './styles';

const CAPTION = 'Members';
const NAME_WIDTH = '40%';
const STATUS_WIDTH = 140;
const REMOVE_WIDTH = 130;
// Under the width it is first drawn at, so its borders never make it scroll.
const TABLE_MIN_WIDTH = 640;

export interface MemberResultsProps {
  members: readonly MemberRow[];
  abilities: GroupAbilities;
  /** The next members are on their way; these stay, dimmed. */
  busy: boolean;
  onRemove: (member: MemberRow) => void;
}
type OneMember = Omit<MemberResultsProps, 'members' | 'busy'> & { member: MemberRow };

function Status({ member }: { member: MemberRow }): JSX.Element {
  const { label, tone } = STATUS_COPY[member.status];
  const note = statusNote(member.status);
  return (
    <>
      <Lozenge tone={tone}>{label}</Lozenge>
      {note === null ? null : <StatusNote>{note}</StatusNote>}
    </>
  );
}

/** Who it is, in one cell. A person without a name goes by their email, not said twice. */
function Member({ member }: { member: MemberRow }): JSX.Element {
  return (
    <S.LeadCell>
      <Avatar name={nameOf(member)} />
      <S.LeadText>
        <S.NameLink href={personHref(member.id)}>{nameOf(member)}</S.NameLink>
        {member.name === null ? null : <S.EmailLine>{member.email}</S.EmailLine>}
      </S.LeadText>
    </S.LeadCell>
  );
}

function RemoveButton({ member, abilities, onRemove }: OneMember): JSX.Element | null {
  return canRemove(abilities, member.sources) ? (
    <TouchButton
      variant="secondary"
      aria-label={`Remove ${nameOf(member)}`}
      onClick={() => onRemove(member)}
    >
      Remove
    </TouchButton>
  ) : null;
}

const FACTS: readonly TableColumn<MemberRow>[] = [
  {
    key: 'name',
    header: 'Name',
    width: NAME_WIDTH,
    cell: (member) => <Member member={member} />,
  },
  { key: 'held', header: 'How they are in', cell: (member) => heldBy(member.sources) },
  {
    key: 'status',
    header: 'Status',
    width: STATUS_WIDTH,
    cell: (member) => <Status member={member} />,
  },
];

function columnsOf({ abilities, onRemove }: MemberResultsProps): readonly TableColumn<MemberRow>[] {
  const remove: TableColumn<MemberRow> = {
    key: 'remove',
    header: 'Remove',
    hideHeader: true,
    align: 'end',
    width: REMOVE_WIDTH,
    cell: (member) => <RemoveButton member={member} abilities={abilities} onRemove={onRemove} />,
  };
  return abilities.remove ? [...FACTS, remove] : FACTS;
}

/** One member as a row: a link to the person, then Remove when it may be used. */
function MemberRowLine(props: OneMember): JSX.Element {
  const { member } = props;
  return (
    <MemberRowItem>
      <S.RowLink href={personHref(member.id)}>
        <Avatar name={nameOf(member)} />
        <S.RowText>
          <S.RowName>{nameOf(member)}</S.RowName>
          {member.name === null ? null : <S.RowCut>{member.email}</S.RowCut>}
          <S.SecondLine>
            {statusLine(member.status)}, {heldBy(member.sources).toLowerCase()}
          </S.SecondLine>
        </S.RowText>
      </S.RowLink>
      <RemoveButton {...props} />
    </MemberRowItem>
  );
}

/** One page of members: a table where there is room for it, a list of rows where not. */
export function MemberResults(props: MemberResultsProps): JSX.Element {
  const { members, busy, ...rest } = props;
  return (
    <>
      <MembersTable>
        <Table
          caption={CAPTION}
          columns={columnsOf(props)}
          rows={members}
          getRowId={(member) => member.id}
          minWidth={TABLE_MIN_WIDTH}
          busy={busy}
        />
      </MembersTable>
      <MembersRows aria-busy={busy || undefined}>
        <S.Rows aria-label={CAPTION}>
          {members.map((member) => (
            <MemberRowLine key={member.id} member={member} {...rest} />
          ))}
        </S.Rows>
      </MembersRows>
    </>
  );
}
