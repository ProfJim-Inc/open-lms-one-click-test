import type { JSX } from 'react';
import { TruncatedRoot } from './TruncatedText.styles';
import type { TruncatedTextProps } from './TruncatedText.types';

/** One line of text cut with an ellipsis; pair it with `useTextOverflow` and a Tooltip. */
export function TruncatedText({ children, ...rest }: TruncatedTextProps): JSX.Element {
  return (
    <TruncatedRoot data-truncated-text="" {...rest}>
      {children}
    </TruncatedRoot>
  );
}
