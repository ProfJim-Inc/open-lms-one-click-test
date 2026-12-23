'use client';

import { Dialog, Notice, RowList } from '@open-lms/maker-ui';
import type { JSX } from 'react';
import { PageStack } from '../../../../_ui/parts';
import { readsText } from './copy';
import { Logo } from './logos';
import type { Source } from './sources';

const LOGO_SIZE = 20;

interface PickSourceProps {
  sources: readonly Source[];
  onPick: (source: Source) => void;
  onClose: () => void;
}

/** The connectors this install has and nobody added yet. */
export function PickSource({ sources, onPick, onClose }: PickSourceProps): JSX.Element {
  const left = sources.filter(({ added }) => !added);
  return (
    <Dialog
      open
      onClose={onClose}
      title="Add a source"
      description={
        left.length === 0 && sources.length > 0
          ? 'Every connector this system has is added.'
          : 'Each learner connects their own account.'
      }
    >
      <PageStack>
        <RowList
          items={left.map((source) => ({
            key: source.id,
            title: source.name,
            caption: readsText(source),
            icon: <Logo source={source} size={LOGO_SIZE} />,
            onClick: () => onPick(source),
          }))}
        />
        {sources.length === 0 ? (
          <Notice tone="info">
            Signing in needs a return address on the server first. The connectors guide in the docs
            has the steps.
          </Notice>
        ) : null}
      </PageStack>
    </Dialog>
  );
}
