import type { JSX } from 'react';
import { InlineCodeRoot } from './InlineCode.styles';
import type { InlineCodeProps } from './InlineCode.types';

/** An identifier such as a prompt key, in monospace secondary text that wraps anywhere. */
export function InlineCode({ size = 'sm', children, ...rest }: InlineCodeProps): JSX.Element {
  return (
    <InlineCodeRoot size={size} {...rest}>
      {children}
    </InlineCodeRoot>
  );
}
