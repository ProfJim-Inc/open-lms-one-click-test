import type { JSX } from 'react';
import { ChevronRightIcon, FolderIcon } from '../../../icons';
import { TruncatedText, useTextOverflow } from '../../data/TruncatedText';
import { Tooltip } from '../../overlays/Tooltip';
import {
  FolderCardActions,
  FolderCardOpen,
  FolderCardRoot,
  FolderGridRoot,
} from './FolderCard.styles';
import type { FolderCardProps, FolderGridProps } from './FolderCard.types';

/** v14 subfolder grid: a list that lays its FolderCards out in responsive columns. */
export function FolderGrid(props: FolderGridProps): JSX.Element {
  return <FolderGridRoot {...props} />;
}

/** A compact folder tile: open button (glyph, name, chevron) plus an independent actions slot. */
export function FolderCard({ name, onOpen, actions, icon }: FolderCardProps): JSX.Element {
  const { ref, overflowing } = useTextOverflow(name);
  return (
    <FolderCardRoot>
      <Tooltip title={name} disabled={!overflowing}>
        <FolderCardOpen type="button" onClick={onOpen}>
          {icon ?? <FolderIcon />}
          <TruncatedText ref={ref}>{name}</TruncatedText>
          <ChevronRightIcon />
        </FolderCardOpen>
      </Tooltip>
      {actions ? <FolderCardActions>{actions}</FolderCardActions> : null}
    </FolderCardRoot>
  );
}
