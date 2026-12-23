export const TITLE = 'How connecting works';
export const SUMMARY = 'You set it up once. Each learner then connects their own account.';

export interface GuideStep {
  title: string;
  detail: string;
  /** Lists the client IDs under the step that needs them. */
  clientIds?: boolean;
}

interface GuidePart {
  key: 'admin' | 'learner';
  title: string;
  steps: readonly GuideStep[];
}

export const PARTS: readonly GuidePart[] = [
  {
    key: 'admin',
    title: 'What you do',
    steps: [
      { title: 'Register Claude and ChatGPT', detail: 'Your server team does this once.' },
      { title: 'Turn on access', detail: 'Organisation, then each tool.' },
      {
        title: 'Add the LMS for everyone',
        detail: 'Optional. Learners start at step 3.',
      },
      { title: 'Stop it any time', detail: 'Turn a tool off on this page.' },
    ],
  },
  {
    key: 'learner',
    title: 'What each learner does',
    steps: [
      { title: 'Copy the connection URL', detail: 'It is under Settings in the LMS.' },
      {
        title: 'Add it in Claude or ChatGPT',
        detail: 'Usually the URL is enough. If not, enter this client ID and no secret:',
        clientIds: true,
      },
      { title: 'Sign in and allow access', detail: 'With their own LMS account.' },
      { title: 'Ask about their learning', detail: '“Which courses are unfinished?”' },
    ],
  },
];

export const LIMITS = 'Read only. A learner shares just their own profile, courses and progress.';
