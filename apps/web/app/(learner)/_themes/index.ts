import { studio } from './studio';
import type { LearnerTheme } from './types';

/** Every learner theme. To add one, write its folder next to `studio` and list it here. */
export const THEMES: readonly [LearnerTheme, ...LearnerTheme[]] = [studio];

/** The theme with this id. An unknown or missing id gets the first, so removing one is safe. */
export function themeFrom(
  id: string | undefined,
  themes: readonly [LearnerTheme, ...LearnerTheme[]] = THEMES,
): LearnerTheme {
  return themes.find((theme) => theme.id === id) ?? themes[0];
}

/** The theme this install uses. Replace the setting here once an admin can pick one. */
export const currentTheme = (): LearnerTheme => themeFrom(process.env.LEARNER_THEME?.trim());
