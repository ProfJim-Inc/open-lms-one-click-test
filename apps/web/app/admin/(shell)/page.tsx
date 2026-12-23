import { adminPage, adminTitle } from '../_guard/admin-page';
import { needsSetup, openSetupFirst } from '../_guard/open-setup';
import { recentActivityFor } from '../_guard/recent-activity';
import { HomeInShell } from '../_ui/home';
import { loadHomeCourses, loadHomeResults, type HomeCourse } from './courses/_list/load';

export const generateMetadata = adminTitle('overview');

/**
 * Courses to manage, or only their results; undefined for a person who may see neither. A manager
 * of some teams is one of those: the API lists courses only for the whole organisation.
 */
async function coursesFor(
  permissions: readonly string[],
): Promise<HomeCourse[] | null | undefined> {
  const readsProgress = permissions.includes('progress.read');
  if (permissions.includes('courses.manage')) {
    return loadHomeCourses(readsProgress);
  }
  return readsProgress ? loadHomeResults() : undefined;
}

export default adminPage('overview', async ({ me, name }) => {
  // The layout asks this too, but Next.js keeps the layout when someone comes from another page.
  await openSetupFirst(me);
  const activity = recentActivityFor(me);
  // Like recent activity, an optional notice must never hold up the rest of Home.
  const setup = me.permissions.includes('platform.manage') ? { needed: needsSetup() } : null;
  const courses = await coursesFor(me.permissions);
  return <HomeInShell name={name} courses={courses} activity={activity} setup={setup} />;
});
