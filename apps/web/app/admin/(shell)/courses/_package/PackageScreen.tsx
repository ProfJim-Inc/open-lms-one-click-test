'use client';

import { Breadcrumbs, Notice, PageHeader } from '@open-lms/maker-ui';
import { useRouter } from 'next/navigation';
import { useEffect, useState, type JSX } from 'react';
import { isPackageKind } from '../../../../_api/package-kind';
import { ShellLink, VisuallyHidden } from '../../../_ui/parts';
import { coursePath } from '../_course/model';
import { Page } from '../_form/styles';
import { LeaveQuestion } from '../_leave/LeaveQuestion';
import { COURSES_PATH } from '../_list/list-state';
import { useScreenOn } from '../_upload/browser';
import { Added } from './Added';
import { Choosing, Refused, saidOf } from './Choosing';
import { PACKAGE_COPY as C } from './package-copy';
import type { PackageUse } from './run';
import { usePackageUpload } from './usePackageUpload';
import { Working } from './Working';

export interface PackageScreenProps {
  course: { id: string; title: string; published: boolean; has: PackageUse['has'] };
}

/** What the course opens now, when that is something else than a package. */
function replacedBy(has: PackageUse['has']): string | null {
  if (has === 'nothing' || isPackageKind(has)) {
    return null;
  }
  if (has === 'link') {
    return C.overLink;
  }
  return has === 'video' ? C.overVideo : C.overOther;
}

function Header({ course }: PackageScreenProps): JSX.Element {
  const isReplacing = isPackageKind(course.has);
  const title = isReplacing ? C.replace : C.upload;
  const trail = [
    { label: 'Courses', href: COURSES_PATH },
    { label: course.title, href: coursePath(course.id) },
    { label: title },
  ];
  return (
    <PageHeader
      title={title}
      description={isReplacing ? C.replaceLead : C.lead}
      breadcrumbs={<Breadcrumbs items={trail} linkComponent={ShellLink} />}
    />
  );
}

/** What the upload will change, for as long as that is still ahead. */
function Ahead({ course }: PackageScreenProps): JSX.Element {
  const replaced = replacedBy(course.has);
  return (
    <>
      {replaced ? <Notice tone="warning">{replaced}</Notice> : null}
      {course.published ? <Notice tone="info">{C.published}</Notice> : null}
    </>
  );
}

/** Pages kept for Back were made before the package was in the course, so they are dropped. */
function useFreshPages(isDone: boolean): void {
  const router = useRouter();
  useEffect(() => {
    if (isDone) {
      router.refresh();
    }
  }, [isDone, router]);
}

/** Uploads a SCORM or cmi5 package into a course, or a new one in place of the one it has. */
export function PackageScreen(props: PackageScreenProps): JSX.Element {
  // As it was on arrival: the page goes on saying what was done, not what could be done next.
  const [course] = useState(props.course);
  const { stage, refused, said, choose, cancel } = usePackageUpload({
    has: course.has,
    into: 'course',
    target: () => Promise.resolve({ courseId: course.id }),
  });
  const during = stage.kind === 'sending' || stage.kind === 'checking' ? stage.kind : null;
  useScreenOn(during !== null);
  useFreshPages(stage.kind === 'done');
  const isWorking = stage.kind !== 'choosing' && stage.kind !== 'done';
  return (
    <Page>
      <Header course={course} />
      {stage.kind === 'done' ? null : <Ahead course={course} />}
      {refused ? <Refused {...refused} /> : null}
      {stage.kind === 'choosing' ? <Choosing onChoose={choose} takeFocus={said !== ''} /> : null}
      {isWorking ? <Working stage={stage} onCancel={cancel} /> : null}
      {stage.kind === 'done' ? <Added added={stage.added} /> : null}
      <VisuallyHidden role="status">{saidOf(stage, said)}</VisuallyHidden>
      {during ? (
        <LeaveQuestion {...C.leaving[during]} confirmLabel={C.leave} cancelLabel={C.stay} />
      ) : null}
    </Page>
  );
}
