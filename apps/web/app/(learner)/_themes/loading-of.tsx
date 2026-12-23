import 'server-only';
import { currentTheme } from './index';
import type { LoadingScreen } from './types';

/** Declares the `loading.tsx` of a page: this theme's shape of that screen. */
export const loadingOf = (screen: LoadingScreen) =>
  function LearnerLoading() {
    const { Loading } = currentTheme();
    return <Loading screen={screen} hasCoach />;
  };
