import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';
import { makeGroupAction } from '../_actions/actions';
import type { Refused } from '../_actions/outcome';
import { groupHref } from '../_list/list-state';
import { useGroupForm, type GroupForm } from './useGroupForm';

const NO_ANSWER: Refused = { kind: 'refused', reason: 'unreachable', requestId: null };

/** Makes a group, then goes to it. */
export function useNewGroup(): { form: GroupForm; sending: boolean } {
  const router = useRouter();
  const busy = useRef(false);
  const [sending, setSending] = useState(false);
  const form = useGroupForm({ name: '', description: '' }, async (body) => {
    // A second Enter lands before the first render that shows the button as busy.
    if (busy.current) {
      return null;
    }
    busy.current = true;
    setSending(true);
    const result = await makeGroupAction(body).catch(() => NO_ANSWER);
    if (result.kind === 'created') {
      // Busy until the group is shown, so it cannot be made twice.
      router.push(`${groupHref(result.id)}?created=1`);
      return null;
    }
    busy.current = false;
    setSending(false);
    if (result.kind === 'refused' && result.reason === 'signed_out') {
      router.refresh();
    }
    return result;
  });
  return { form, sending };
}
