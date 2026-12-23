import type { JSX } from 'react';
import { useShellLayout } from '../AppShell/ShellLayoutContext';
import { initialsOf } from '../../data/Avatar/initials';
import { AccountName, AccountRole, AccountRoot, AccountText, Avatar } from './ShellAccount.styles';
import type { ShellAccountProps } from './ShellAccount.types';

/** Signed-in person for the topbar: avatar, name and role. Display only; the menu comes later. */
export function ShellAccount(props: ShellAccountProps): JSX.Element {
  const { name, role, avatar, compact, ...root } = props;
  const layout = useShellLayout();
  const hidden = compact ?? layout === 'phone';
  return (
    <AccountRoot {...root}>
      <Avatar aria-hidden="true">{avatar ?? initialsOf(name)}</Avatar>
      <AccountText data-compact={hidden}>
        <AccountName>{name}</AccountName>
        {role ? <AccountRole>{role}</AccountRole> : null}
      </AccountText>
    </AccountRoot>
  );
}
