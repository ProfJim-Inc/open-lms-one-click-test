'use client';

import type { Group, GroupMembersRemoved } from '@open-lms/contracts';
import { useEffect, useRef, useState, type RefObject } from 'react';
import { nameOf } from '../../_copy/people';
import { removeMembersAction } from '../_actions/actions';
import { REMOVE_COPY } from '../_copy/groups';
import { problemMessage } from './ChangeMessage';
import type { MemberRow } from './load';
import type { GroupChanges, Message } from './useGroupChanges';

function messageOf(outcome: GroupMembersRemoved, name: string): Message {
  const place = 'members';
  if (outcome.removed.length > 0) {
    return { place, tone: 'done', text: REMOVE_COPY.removed(name) };
  }
  return outcome.stillMembers.length > 0
    ? { place, tone: 'problem', text: REMOVE_COPY.still(name) }
    : { place, tone: 'done', text: REMOVE_COPY.absent(name) };
}

export interface RemoveMember {
  open: boolean;
  /** Who the dialog is about; kept while it closes so its words do not flip. */
  name: string;
  ask: (member: MemberRow) => void;
  close: () => void;
  confirm: () => void;
}

/**
 * The Remove button goes with the person it removed, and focus would go with it. Once the list
 * is drawn without that button, focus moves to the list, so a keyboard user keeps their place.
 */
function useFocusKept(list: RefObject<HTMLElement | null>, shown: unknown, open: boolean) {
  const removed = useRef(false);
  useEffect(() => {
    if (removed.current && !open && document.activeElement === document.body) {
      removed.current = false;
      list.current?.focus();
    }
  }, [list, shown, open]);
  return removed;
}

export interface RemoveMemberOptions {
  group: Group;
  changes: GroupChanges;
  /** The list, which can take focus, and the rows it shows. */
  list: RefObject<HTMLElement | null>;
  shown: unknown;
}

/** Removing one member: asks first, then says what became of it. */
export function useRemoveMember(options: RemoveMemberOptions): RemoveMember {
  const { group, changes, list, shown } = options;
  const [asked, setAsked] = useState<{ member: MemberRow; open: boolean } | null>(null);
  const open = asked?.open ?? false;
  const removed = useFocusKept(list, shown, open);
  const name = asked === null ? '' : nameOf(asked.member);
  const close = (): void => setAsked((current) => current && { ...current, open: false });
  const remove = async (member: MemberRow): Promise<void> => {
    const result = await changes.run('members', () => removeMembersAction(group.id, [member.id]));
    removed.current = result?.kind === 'removed';
    if (result?.kind === 'removed') {
      changes.say(messageOf(result.outcome, nameOf(member)));
    } else if (result?.kind === 'refused') {
      changes.say(problemMessage('members', result));
    }
    close();
  };
  return {
    open,
    name,
    ask: (member) => setAsked({ member, open: changes.pending === null }),
    close,
    confirm: () => {
      if (asked !== null) {
        void remove(asked.member);
      }
    },
  };
}
