import { adminPage, adminTitle } from '../../../../_guard/admin-page';
import { PageRefused } from '../../../../_ui/pages';
import { TITLE } from '../../_mayread/copy';
import { loadMayReadPage, mayDecide } from '../../_mayread/load';
import { MayReadScreen } from '../../_mayread/MayReadScreen';

interface PageProps {
  params?: Promise<{ id?: string }>;
}

export const generateMetadata = adminTitle('courses');

export default adminPage('courses', async ({ me }, props: PageProps | undefined) => {
  if (!mayDecide(me.permissions)) {
    return <PageRefused label={TITLE} />;
  }
  const params = await props?.params;
  return <MayReadScreen view={await loadMayReadPage(params?.id)} />;
});
