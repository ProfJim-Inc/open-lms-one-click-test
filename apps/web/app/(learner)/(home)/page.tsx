import { learnerFailure, learnerPage, learnerTitle } from '../_guard/learner-page';
import { loadLearnerHome } from '../_home/load';
import { currentTheme } from '../_themes';
import { RememberEmpty } from '../_themes/known-empty';

export const generateMetadata = learnerTitle('Home');

export default learnerPage(async () => {
  const home = await loadLearnerHome();
  if (!home.ok) {
    return learnerFailure(home.failure);
  }
  const { Home } = currentTheme();
  const { skills, courses } = home.data;
  const cards = skills.length > 0 ? skills : courses;
  return (
    <>
      <Home home={home.data} />
      {cards ? <RememberEmpty screen="home" isEmpty={cards.length === 0} /> : null}
    </>
  );
});
