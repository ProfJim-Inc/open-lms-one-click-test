import { hasNoCourses } from '../../_courses/no-courses';
import { learnerFailure, learnerPage, learnerTitle } from '../../_guard/learner-page';
import { loadCourses, loadDueDates } from '../../_learning/load';
import { loadNextCourse, loadPaths } from '../../_learning/paths';
import { currentTheme } from '../../_themes';
import { RememberEmpty } from '../../_themes/known-empty';
import { MY_COURSES_TITLE } from '../../_ui/routes';

export const generateMetadata = learnerTitle(MY_COURSES_TITLE);

// Only the first page is read here; the list asks for each further page when the learner does.
export default learnerPage(async () => {
  const [result, paths] = await Promise.all([loadCourses(), loadPaths()]);
  if (!result.ok) {
    return learnerFailure(result.failure);
  }
  const next = await loadNextCourse(result.data, paths);
  const { Courses } = currentTheme();
  return (
    <>
      <Courses first={result.data} due={loadDueDates()} paths={paths} next={next} />
      <RememberEmpty screen="courses" isEmpty={hasNoCourses(result.data)} />
    </>
  );
});
