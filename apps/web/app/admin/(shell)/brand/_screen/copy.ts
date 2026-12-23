import type { ChangeFailure } from './change';

export const COPY = {
  eyebrow: 'Brand',
  title: 'Your logo, your colors',
  publish: 'Publish',
  publishing: 'Publishing…',
  published: 'Published. People see it from the next page they open.',
  current: 'Choose how your site looks to everyone.',
  unpublished: 'You have changes that are not published yet.',
  brand: 'Your brand',
  mainColor: 'Main color',
  accentColor: 'Accent color',
  standardColors: 'Use the standard colors',
  logo: 'Logo',
  logoHint: 'SVG or PNG, at least 256 px wide.',
  logoAlt: 'Your logo',
  chooseLogo: 'Choose a logo',
  removeLogo: 'Remove',
  background: 'Background picture',
  backgroundHint: 'Shown behind every learner screen.',
  backgroundAlt: 'The background picture',
  chooseBackground: 'Choose a picture',
  standardBackground: 'Use the standard picture',
  unreadable: 'This file could not be read as a picture. Choose an SVG, PNG, JPG or WebP file.',
} as const;

const FAILURES: Readonly<Record<ChangeFailure, string>> = {
  invalid: 'Something here could not be saved. Check the colors and pictures.',
  refused: 'Your account may not change this. Ask an administrator.',
  signed_out: 'You are signed out. Sign in again, then try once more.',
  failed: 'It could not be published. Try again in a moment.',
  unreachable: 'No answer came back, so it may not be published. Reload the page to check.',
};

export const failureOf = (kind: keyof typeof FAILURES): string => FAILURES[kind];
