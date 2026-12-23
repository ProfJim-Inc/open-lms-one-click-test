import { CourseParams } from '@open-lms/contracts';
import { adminPage, adminTitle } from '../../../_guard/admin-page';
import { PageRefused } from '../../../_ui/pages';
import { abilitiesOf } from '../../courses/_course/abilities';
import { loadLearners } from '../../courses/_learners/load';
import type { AddressParams } from '../../courses/_list/list-state';
import { loadReportTitle } from '../../courses/_report/load';
import { ReportScreen } from '../../courses/_report/ReportScreen';

interface PageProps {
  params?: Promise<{ id?: string }>;
  searchParams?: Promise<AddressParams>;
}

export const generateMetadata = adminTitle('analytics');

export default adminPage('analytics', async ({ me }, props: PageProps | undefined) => {
  // Only for someone who reads progress across the organisation. The API would also give a manager
  // of some teams the course's learners in those teams.
  if (!me.permissions.includes('progress.read')) {
    return <PageRefused label="This report" />;
  }
  const [params, query] = await Promise.all([props?.params, props?.searchParams]);
  const course = CourseParams.safeParse({ courseId: params?.id });
  if (!course.success) {
    return <ReportScreen report={null} abilities={abilitiesOf(me.permissions)} />;
  }
  const id = course.data.courseId;
  const [title, view] = await Promise.all([
    loadReportTitle(id, query?.course),
    loadLearners(id, query?.after),
  ]);
  return <ReportScreen report={{ id, title, view }} abilities={abilitiesOf(me.permissions)} />;
});
