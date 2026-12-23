import { redirect } from 'next/navigation';
import { listVideoUploads } from '../../../../../_api/video-uploads';
import { adminPage, adminTitle } from '../../../../_guard/admin-page';
import { abilitiesOf } from '../../_course/abilities';
import { CourseScreen } from '../../_course/CourseScreen';
import { loadCourseView } from '../../_course/load';
import { contentPath, coursePath } from '../../_course/model';
import { takesVideo } from '../../_upload/takes-video';
import { UploadScreen } from '../../_upload/UploadScreen';

interface PageProps {
  params?: Promise<{ id?: string }>;
}

export const generateMetadata = adminTitle('courses');

export default adminPage('courses', async ({ me }, props: PageProps | undefined) => {
  const view = await loadCourseView((await props?.params)?.id);
  if (view.kind !== 'course') {
    const abilities = abilitiesOf(me.permissions);
    return <CourseScreen view={view} learners={null} abilities={abilities} mark={null} />;
  }
  const { id, title, published, content, moduleCounts } = view.course;
  if (moduleCounts) {
    redirect(contentPath(id));
  }
  if (!takesVideo(content)) {
    redirect(coursePath(id));
  }
  // Without the list an upload still works: the file is then sent from its beginning.
  const uploads = await listVideoUploads(id);
  return (
    <UploadScreen
      course={{ id, title, published }}
      has={content?.kind ?? 'nothing'}
      open={uploads.ok ? uploads.data.items : []}
    />
  );
});
