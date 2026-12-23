'use client';

import {
  ArrowRightIcon,
  Button,
  EmptyState,
  PageHeader,
  PanelCard,
  PlusIcon,
  useShellLayout,
} from '@open-lms/maker-ui';
import { useRouter } from 'next/navigation';
import { Suspense, useEffect, useState, type JSX, type ReactNode } from 'react';
import { coursePath } from '../(shell)/courses/_course/model';
import { reportPath } from '../(shell)/courses/_list/areas';
import { CourseGrid } from '../(shell)/courses/_list/CourseGrid';
import type { HomeCourse } from '../(shell)/courses/_list/load';
import type { ActivityResult } from './activity';
import { ActivityList } from './ActivityList';
import { AdminIcon } from './AdminIcon';
import { dateLine, greetingFor, HOME_COPY, leadFor } from './home-copy';
import { courseLine } from './home-courses';
import { Eyebrow, Section, SectionHead, SectionTitle, SeeAll } from './home-styles';
import { Card, PageStack } from './parts';
import { SetupNotice, type HomeSetup } from './SetupNotice';
import { useShellMenu } from './shell-menu';

const COURSES_KEY = 'courses';
const ANALYTICS_KEY = 'analytics';
const SETTINGS_KEY = 'settings';
const AUDIT_KEY = 'audit';

// The server does not know the person's clock, so the date and greeting are drawn once mounted.
function useNow(): Date | null {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => setNow(new Date()), []);
  return now;
}

const PANEL_SPACE = { padding: { xs: '16px', md: '24px 28px' }, gap: '8px' };

function HomeSection(props: {
  title: string;
  link: { label: string; href: string };
  boxed?: boolean;
  children: ReactNode;
}): JSX.Element {
  const { title, link, boxed = false, children } = props;
  const head = (
    <SectionHead>
      <SectionTitle>{title}</SectionTitle>
      <SeeAll href={link.href}>
        {link.label}
        <ArrowRightIcon size={16} />
      </SeeAll>
    </SectionHead>
  );
  return (
    <Section aria-label={title}>
      {boxed ? (
        <PanelCard outerSx={{ p: 0 }} innerSx={PANEL_SPACE}>
          {head}
          {children}
        </PanelCard>
      ) : (
        <>
          {head}
          {children}
        </>
      )}
    </Section>
  );
}

/** The first few courses: to manage them, or to read how people are doing in them. */
const LISTS = {
  courses: {
    title: HOME_COPY.courses,
    empty: HOME_COPY.coursesEmptyBody,
    failed: HOME_COPY.coursesFailedBody,
    hrefOf: ({ id }: HomeCourse): string => coursePath(id),
  },
  results: {
    title: HOME_COPY.results,
    empty: HOME_COPY.resultsEmptyBody,
    failed: HOME_COPY.resultsFailedBody,
    hrefOf: reportPath,
  },
} as const;

function Courses(props: {
  list: keyof typeof LISTS;
  path: string;
  courses: readonly HomeCourse[] | null;
}): JSX.Element {
  const { path, courses } = props;
  const { title, empty, failed, hrefOf } = LISTS[props.list];
  return (
    <HomeSection title={title} link={{ label: HOME_COPY.seeAll, href: path }}>
      {courses === null || courses.length === 0 ? (
        <Card>
          <EmptyState
            icon={<AdminIcon name="book" />}
            title={courses ? HOME_COPY.coursesEmptyTitle : HOME_COPY.coursesFailedTitle}
            body={courses ? empty : failed}
          />
        </Card>
      ) : (
        <CourseGrid courses={courses} small busy={false} hrefOf={hrefOf} lineOf={courseLine} />
      )}
    </HomeSection>
  );
}

/** The newest changes, for a person who may read the audit log. */
export interface AuditActivity {
  path: string;
  result: Promise<ActivityResult>;
}

function Changes({ audit, now }: { audit: AuditActivity; now: Date | null }): JSX.Element {
  return (
    <HomeSection
      boxed
      title={HOME_COPY.activity}
      link={{ label: HOME_COPY.auditLog, href: audit.path }}
    >
      <ActivityList result={audit.result} now={now} />
    </HomeSection>
  );
}

export interface HomeProps {
  name: string;
  setup?: HomeSetup | null;
  /** Where Courses lives, when the person may open it. */
  coursesPath: string | null;
  /** The first few courses; null when they could not be read, undefined when the person may not see them. */
  courses: readonly HomeCourse[] | null | undefined;
  /** Where Analytics lives, when the person may open it. */
  analyticsPath: string | null;
  audit: AuditActivity | null;
  now: Date | null;
}

/** The person's courses or, for who manages none, their results; nothing for who may see neither. */
function CourseSection(
  props: Pick<HomeProps, 'coursesPath' | 'analyticsPath' | 'courses'>,
): JSX.Element | null {
  const { coursesPath, analyticsPath, courses } = props;
  const path = coursesPath ?? analyticsPath;
  if (path === null || courses === undefined) {
    return null;
  }
  return <Courses list={coursesPath ? 'courses' : 'results'} path={path} courses={courses} />;
}

function NewCourse({ coursesPath }: { coursesPath: string }): JSX.Element {
  const router = useRouter();
  return (
    <Button startIcon={<PlusIcon />} onClick={(): void => router.push(`${coursesPath}/new`)}>
      {HOME_COPY.newCourse}
    </Button>
  );
}

/** The admin home: a greeting, the person's courses or their results and, for who may read the log, the latest changes. */
export function Home(props: HomeProps): JSX.Element {
  const { name, coursesPath, courses, analyticsPath, audit, now } = props;
  // The date is decoration, and the phone bar already takes a line.
  const showsDate = useShellLayout() !== 'phone';
  const greeting = now ? greetingFor(name, now.getHours()) : '\u00a0';
  return (
    <PageStack>
      <PageHeader
        breadcrumbs={showsDate ? <Eyebrow>{now ? dateLine(now) : null}</Eyebrow> : undefined}
        title={greeting}
        description={leadFor(coursesPath !== null, analyticsPath !== null)}
        actions={coursesPath ? <NewCourse coursesPath={coursesPath} /> : undefined}
      />
      {props.setup ? (
        <Suspense fallback={null}>
          <SetupNotice {...props.setup} />
        </Suspense>
      ) : null}
      <CourseSection {...{ coursesPath, analyticsPath, courses }} />
      {audit ? <Changes audit={audit} now={now} /> : null}
    </PageStack>
  );
}

/** Home inside the shell: what it offers follows the entries the shell's menu shows. */
export function HomeInShell(props: {
  name: string;
  setup?: HomeProps['setup'];
  courses: HomeProps['courses'];
  activity: Promise<ActivityResult> | null;
}): JSX.Element {
  const { name, courses, activity } = props;
  const entries = useShellMenu();
  const pathOf = (key: string): string | null =>
    entries.find((entry) => entry.key === key)?.path ?? null;
  const tabs = entries.find((entry) => entry.key === SETTINGS_KEY)?.tabs;
  const auditPath = tabs?.find((tab) => tab.key === AUDIT_KEY)?.path;
  return (
    <Home
      name={name}
      setup={props.setup}
      coursesPath={pathOf(COURSES_KEY)}
      courses={courses}
      analyticsPath={pathOf(ANALYTICS_KEY)}
      audit={activity && auditPath ? { path: auditPath, result: activity } : null}
      now={useNow()}
    />
  );
}
