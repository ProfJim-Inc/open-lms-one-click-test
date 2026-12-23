import type { JSX } from 'react';
import { EmptyAction, EmptyBody, EmptyIcon, EmptyRoot, EmptyTitle } from './EmptyState.styles';
import type { EmptyStateProps } from './EmptyState.types';

/** Nothing-to-show block (v14 `.empty`): icon tile, title, one body line, an action. */
export function EmptyState({ title, body, icon, action, ...rest }: EmptyStateProps): JSX.Element {
  return (
    <EmptyRoot {...rest} data-empty-state="">
      {icon ? (
        <EmptyIcon data-empty-icon="" aria-hidden="true">
          {icon}
        </EmptyIcon>
      ) : null}
      <EmptyTitle>{title}</EmptyTitle>
      {body ? <EmptyBody data-empty-body="">{body}</EmptyBody> : null}
      {action ? <EmptyAction>{action}</EmptyAction> : null}
    </EmptyRoot>
  );
}
