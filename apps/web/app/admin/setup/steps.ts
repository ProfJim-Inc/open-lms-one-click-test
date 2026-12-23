import type { Setup } from '@open-lms/contracts';

export const STEPS = ['sign-in', 'name', 'people', 'content'] as const;
export type Step = (typeof STEPS)[number];
export type Screen = Step | 'ready';

export const addressOf = (screen: Screen) => `/admin/setup?step=${screen}`;

export function screenFrom(values: string[], saved: Setup): Screen {
  const asked = values.length === 1 ? values[0] : undefined;
  if (asked === 'ready' && saved.completedAt && saved.choices) {
    return asked;
  }
  return STEPS.find((step) => step === asked) ?? STEPS[0];
}

// As on New course, moving within the form must not re-read or replace the draft.
export function goTo(screen: Screen): void {
  window.history.pushState(null, '', addressOf(screen));
}
