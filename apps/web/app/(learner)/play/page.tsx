import { learnerPage, learnerTitle } from '../_guard/learner-page';
import { currentTheme } from '../_themes';

export const generateMetadata = learnerTitle('Your course');

// Where the items of a sample course open. Real courses play on their own page.
export default learnerPage(() => {
  const { Notice } = currentTheme();
  return <Notice title="Your course" text="Playing this item is not connected yet." />;
});
