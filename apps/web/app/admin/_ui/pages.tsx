'use client';

import {
  ArrowRightIcon,
  EmptyState,
  PageHeader,
  SearchIcon,
  ShieldIcon,
  SkeletonGroup,
  SkeletonPresets,
} from '@open-lms/maker-ui';
import type { JSX } from 'react';
import { ADMIN_HOME } from '../_menu/menu';
import { AdminIcon } from './AdminIcon';
import { ActionLink, Card, PageStack } from './parts';
import type { ShellEntry } from './shell-model';

function HomeLink(): JSX.Element {
  return (
    <ActionLink href={ADMIN_HOME}>
      Go to Home
      <ArrowRightIcon />
    </ActionLink>
  );
}

/** A section whose screens come in a later change: its heading and an honest empty state. */
export function SectionPlaceholder({ entry }: { entry: ShellEntry }): JSX.Element {
  return (
    <PageStack>
      <PageHeader title={entry.label} description={entry.summary} />
      <Card>
        <EmptyState
          icon={<AdminIcon name={entry.icon} />}
          title="This section is not built yet"
          body={`${entry.label} arrives in a later change. Nothing is missing from your account.`}
        />
      </Card>
    </PageStack>
  );
}

/** Shown in place of a page the person opened without holding its permission. */
export function PageRefused({ label }: { label: string }): JSX.Element {
  return (
    <PageStack>
      <PageHeader title="You do not have access to this page" />
      <Card>
        <EmptyState
          icon={<ShieldIcon />}
          title={`${label} is not part of your account`}
          body="Ask an administrator if you need it. The menu shows everything you can open."
          action={<HomeLink />}
        />
      </Card>
    </PageStack>
  );
}

export function PageNotFound(): JSX.Element {
  return (
    <PageStack>
      <PageHeader title="This page does not exist" />
      <Card>
        <EmptyState
          icon={<SearchIcon />}
          title="Nothing lives at this address"
          body="The link may be old or mistyped. The menu shows everything you can open."
          action={<HomeLink />}
        />
      </Card>
    </PageStack>
  );
}

export function PageLoading(): JSX.Element {
  return (
    <SkeletonGroup
      loading
      label="page"
      fallback={
        <PageStack>
          <SkeletonPresets.PageHeader />
          <SkeletonPresets.Card />
        </PageStack>
      }
    >
      {null}
    </SkeletonGroup>
  );
}
