import type { JSX } from 'react';
import { ActionLink } from '../../../_ui/parts';
import { TOOL_INSTEAD_PATH } from './paths';
import * as S from './styles';
import { TOOL_COPY as C } from './tool-copy';

/** Under an empty new course: the way to a course that is one outside tool. */
export function ToolInstead(): JSX.Element {
  return (
    <S.Instead>
      <span>{C.instead}</span>
      <ActionLink href={TOOL_INSTEAD_PATH}>{C.insteadLink}</ActionLink>
    </S.Instead>
  );
}
