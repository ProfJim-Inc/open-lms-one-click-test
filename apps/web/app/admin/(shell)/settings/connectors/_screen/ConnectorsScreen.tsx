'use client';

import { styled } from '@mui/material/styles';
import { Button, EmptyState, PageHeader, PlusIcon } from '@open-lms/maker-ui';
import { useRef, useState, type JSX, type ReactNode } from 'react';
import { ProblemCard } from '../../../../_list/ProblemCard';
import type { ListProblem } from '../../../../_list/problem';
import { AdminIcon } from '../../../../_ui/AdminIcon';
import { Card, PageStack } from '../../../../_ui/parts';
import { SettingsTabs } from '../../../../_ui/settings';
import type { ShellEntry } from '../../../../_ui/shell-model';
import { PickSource } from './PickSource';
import { Remove } from './Remove';
import { SetUp } from './SetUp';
import { SourceList } from './SourceList';
import type { Source } from './sources';

export type ConnectorsView =
  | { kind: 'ready'; sources: readonly Source[] }
  /** This install has connectors turned off. */
  | { kind: 'off' }
  | { kind: 'problem'; problem: ListProblem };

type Asking = { what: 'pick' } | { what: 'set_up' | 'remove'; source: Source } | null;

// Takes no room while empty, but stays there, so a screen reader hears the first message.
const News = styled('p')(({ theme }) => ({
  ...theme.typography.bodyM,
  margin: 0,
  '&:empty': { position: 'absolute' },
}));

const EMPTY = {
  none: {
    title: 'No sources yet',
    body: 'Add a source, and learners can connect it in their settings.',
  },
  off: {
    title: 'Connectors are off on this server',
    body: 'Whoever runs the server turns them on first. The connectors guide in the docs has the steps.',
  },
} as const;

interface PartProps {
  entry: ShellEntry;
}

const Empty = ({ entry, why }: PartProps & { why: keyof typeof EMPTY }): JSX.Element => (
  <Card>
    <EmptyState icon={<AdminIcon name={entry.icon} />} {...EMPTY[why]} />
  </Card>
);

interface PageProps extends PartProps {
  /** Set when there is a list to count; the page's own name otherwise. */
  title?: string;
  action?: ReactNode;
  children: ReactNode;
}

const Page = ({ entry, title = entry.label, action, children }: PageProps): JSX.Element => (
  <PageStack>
    <PageHeader
      breadcrumbs={<SettingsTabs current={entry.key} />}
      title={title}
      description="Learners only see the sources you add here."
      actions={action}
    />
    {children}
  </PageStack>
);

/** Which dialog is open, what the last one did, and where focus goes when it closes. */
function useAsking() {
  const [asking, setAsking] = useState<Asking>(null);
  const [news, setNews] = useState('');
  const addButton = useRef<HTMLButtonElement>(null);
  // Set when the button that opened the dialog is gone by the time it closes.
  const back = useRef<HTMLElement | null>(null);
  const ask = (next: Asking, goBack: HTMLElement | null = null): void => {
    back.current = goBack;
    setNews('');
    setAsking(next);
  };
  const close = (): void => setAsking(null);
  const done = (message: string): void => {
    back.current = addButton.current;
    setNews(message);
    close();
  };
  return { asking, news, addButton, back, ask, close, done };
}

type DialogsProps = ReturnType<typeof useAsking> & { sources: readonly Source[] };

function Dialogs(props: DialogsProps): JSX.Element | null {
  const { asking, sources, addButton, back, ask, close, done } = props;
  if (asking === null) {
    return null;
  }
  if (asking.what === 'pick') {
    const pick = (source: Source): void => ask({ what: 'set_up', source }, addButton.current);
    return <PickSource sources={sources} onPick={pick} onClose={close} />;
  }
  const Question = asking.what === 'set_up' ? SetUp : Remove;
  return <Question source={asking.source} returnFocus={back} onDone={done} onClose={close} />;
}

/** Every connector only reads: the API has no way to change anything in the other system. */
const countOf = (added: number, all: number): string => `${added} of ${all} added, all read-only`;

function Sources({ entry, sources }: PartProps & { sources: readonly Source[] }): JSX.Element {
  const state = useAsking();
  const { news, addButton, ask } = state;
  const added = sources.filter((source) => source.added);
  const add = (
    <Button ref={addButton} startIcon={<PlusIcon />} onClick={() => ask({ what: 'pick' })}>
      Add a source
    </Button>
  );
  return (
    <Page entry={entry} title={countOf(added.length, sources.length)} action={add}>
      <News role="status">{news}</News>
      {added.length === 0 ? (
        <Empty entry={entry} why="none" />
      ) : (
        <SourceList
          sources={added}
          onEdit={(source) => ask({ what: 'set_up', source })}
          onRemove={(source) => ask({ what: 'remove', source })}
        />
      )}
      <Dialogs {...state} sources={sources} />
    </Page>
  );
}

/** The connectors learners may use: the admin adds them from the ones this install has. */
export function ConnectorsScreen({ entry, view }: PartProps & { view: ConnectorsView }) {
  if (view.kind === 'ready') {
    return <Sources entry={entry} sources={view.sources} />;
  }
  return (
    <Page entry={entry}>
      {view.kind === 'problem' ? (
        <ProblemCard problem={view.problem} rows="connectors" clearHref={entry.path} />
      ) : (
        <Empty entry={entry} why={view.kind} />
      )}
    </Page>
  );
}
