import type { JSX } from 'react';
import { NoticeAction, NoticeIcon, NoticeRoot, NoticeText } from './Notice.styles';
import type { NoticeProps } from './Notice.types';

/** An inline message in a page or panel (v14 `.msg`): info, warning or neutral. */
export function Notice({
  tone = 'info',
  icon,
  children,
  action,
  ...rest
}: NoticeProps): JSX.Element {
  return (
    <NoticeRoot tone={tone} data-tone={tone} {...rest}>
      {icon ? (
        <NoticeIcon tone={tone} aria-hidden="true">
          {icon}
        </NoticeIcon>
      ) : null}
      <NoticeText>{children}</NoticeText>
      {action ? <NoticeAction>{action}</NoticeAction> : null}
    </NoticeRoot>
  );
}
