'use client';

import { styled } from '@mui/material/styles';
import {
  AlertIcon,
  Avatar,
  Button,
  ClockIcon,
  EmptyState,
  SkeletonGroup,
  SkeletonPresets,
} from '@open-lms/maker-ui';
import { useRouter } from 'next/navigation';
import { Suspense, use, type JSX } from 'react';
import type { ActivityResult, ActivityRow } from './activity';
import { HOME_COPY } from './home-copy';
import { timeAgo } from './time-ago';

const AVATAR = 36;
const NARROW = '@container page (max-width: 559.95px)';

const List = styled('ul')({ margin: 0, padding: 0, listStyle: 'none' });

const Item = styled('li')(({ theme }) => ({
  display: 'grid',
  gridTemplateColumns: `${AVATAR}px minmax(0, 1fr) auto`,
  alignItems: 'center',
  columnGap: theme.maker.space.sm + 2,
  padding: `${theme.maker.space.sm + 2}px 0`,
  '& + &': { borderTop: `1px solid ${theme.maker.border.default}` },
  // On a phone the time goes under the sentence, so the sentence keeps the width.
  [NARROW]: {
    gridTemplateColumns: `${AVATAR}px minmax(0, 1fr)`,
    alignItems: 'start',
    // The picture stands beside both lines, so a short sentence keeps its time close.
    '& > :first-child': { gridRow: '1 / span 2' },
    '& > time': { gridColumn: 2 },
  },
}));

const Sentence = styled('span')(({ theme }) => ({
  ...theme.typography.body,
  minWidth: 0,
  overflowWrap: 'anywhere',
  color: theme.maker.scale.ink['700'],
  '& b': { fontWeight: 500, color: theme.maker.text.primary },
  '& b:last-of-type': { color: theme.maker.text.link },
}));

const Time = styled('time')(({ theme }) => ({
  ...theme.typography.bodySm,
  minHeight: '1lh',
  whiteSpace: 'nowrap',
  color: theme.maker.text.secondary,
}));

function Row({ row, now }: { row: ActivityRow; now: Date | null }): JSX.Element {
  return (
    <Item>
      <Avatar name={row.who} />
      <Sentence>
        <b>{row.who}</b> {row.did} <b>{row.to}</b>
        {row.after ? ` ${row.after}` : null}
      </Sentence>
      <Time dateTime={row.at}>{now ? timeAgo(row.at, now) : null}</Time>
    </Item>
  );
}

function Failed(): JSX.Element {
  const router = useRouter();
  return (
    <div role="alert">
      <EmptyState
        icon={<AlertIcon />}
        title={HOME_COPY.activityFailedTitle}
        body={HOME_COPY.activityFailedBody}
        action={
          <Button variant="secondary" onClick={(): void => router.refresh()}>
            Try again
          </Button>
        }
      />
    </div>
  );
}

function Loaded(props: { result: Promise<ActivityResult>; now: Date | null }): JSX.Element {
  const result = use(props.result);
  if (result.kind === 'failed') {
    return <Failed />;
  }
  if (result.rows.length === 0) {
    return (
      <EmptyState
        icon={<ClockIcon />}
        title={HOME_COPY.auditEmptyTitle}
        body={HOME_COPY.auditEmptyBody}
      />
    );
  }
  return (
    <List>
      {result.rows.map((row) => (
        <Row key={row.id} row={row} now={props.now} />
      ))}
    </List>
  );
}

/** The newest changes in the organisation, from the audit log, while the rest of Home is up. */
export function ActivityList(props: {
  result: Promise<ActivityResult>;
  now: Date | null;
}): JSX.Element {
  const waiting = (
    <SkeletonGroup loading label="recent activity" fallback={<SkeletonPresets.ListRows />}>
      {null}
    </SkeletonGroup>
  );
  return (
    <Suspense fallback={waiting}>
      <Loaded {...props} />
    </Suspense>
  );
}
