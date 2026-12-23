'use client';

import { Menu } from '@open-lms/maker-ui';
import { useRouter } from 'next/navigation';
import type { JSX } from 'react';
import { toolCoursePath } from '../../../courses/_tool/paths';
import * as Rows from '../../sign-in/_screen/styles';
import * as C from '../_copy/screen';
import type { OutsideTool } from '../_state/tool';
import { ToolRows } from './styles';

/** What can be asked about one tool of the list. */
export type RowAsk = keyof typeof C.MENU;

export interface ToolListProps {
  tools: readonly OutsideTool[];
  sharesPersonData: boolean;
  /** The person may also make courses. */
  canMakeCourse: boolean;
  /** A change is on its way: the rows stay, dimmed. */
  busy: boolean;
  onAsk: (kind: RowAsk, tool: OutsideTool) => void;
}

type ToolRowProps = Pick<ToolListProps, 'sharesPersonData' | 'canMakeCourse' | 'onAsk'> & {
  tool: OutsideTool;
};

function ToolRow(props: ToolRowProps): JSX.Element {
  const { tool, sharesPersonData, canMakeCourse, onAsk } = props;
  const router = useRouter();
  const makeCourse = {
    id: 'course',
    label: C.MAKE_COURSE,
    onSelect: () => router.push(toolCoursePath(tool.id)),
  };
  const asks = (Object.keys(C.MENU) as RowAsk[]).map((kind) => ({
    id: kind,
    label: C.MENU[kind],
    danger: kind === 'remove',
    onSelect: () => onAsk(kind, tool),
  }));
  return (
    <Rows.Row>
      <Rows.TokenText>
        <Rows.Name>{tool.name}</Rows.Name>
        <Rows.Facts>
          <span>{new URL(tool.targetLinkUri).host}</span>
          <span>{C.toldAbout(tool, sharesPersonData)}</span>
        </Rows.Facts>
      </Rows.TokenText>
      <Rows.RowActions>
        <Menu label={C.menuLabel(tool.name)} items={canMakeCourse ? [makeCourse, ...asks] : asks} />
      </Rows.RowActions>
    </Rows.Row>
  );
}

/** The tools by name, each with where it is and what it is told about a learner. */
export function ToolList({ tools, busy, ...row }: ToolListProps): JSX.Element {
  return (
    <ToolRows aria-label={C.LIST_LABEL} aria-busy={busy || undefined}>
      {tools.map((tool) => (
        <ToolRow key={tool.id} tool={tool} {...row} />
      ))}
    </ToolRows>
  );
}
