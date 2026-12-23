import { redirect } from 'next/navigation';
import { learnerPage, learnerTitle } from '../_guard/learner-page';
import { loadCoach } from '../_home/coach';
import { currentTheme } from '../_themes';

export const generateMetadata = learnerTitle('Your coach');

/** A connected coach is on Home, and one that was switched off is nowhere. */
export default learnerPage(async () => {
  const coach = await loadCoach();
  if (coach === null || coach.href !== null) {
    redirect('/');
  }
  const { Notice } = currentTheme();
  return <Notice title="Your coach" text="Your coach is not connected yet. Ask your admin." />;
});
