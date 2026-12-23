import type { Course, CourseItem } from './model';

/** Invented data, to see the screens before they are connected to the API. */
const item = (title: string, kind: string, done = false): CourseItem => {
  const id = title.toLowerCase().replaceAll(' ', '-');
  return { id, title, kind, done, href: `/play?item=${id}` };
};

export const SAMPLE_COURSES: readonly Course[] = [
  {
    id: 'sales-onboarding',
    title: 'Sales onboarding',
    summary: 'Handle price push-back and close renewals with confidence.',
    due: '2027-01-08',
    finishedOn: null,
    certificateAt: 80,
    modules: [
      {
        id: 'basics',
        title: 'The basics',
        opensAfter: null,
        items: [
          item('Welcome', 'Text', true),
          item('Why price objections happen', 'Video', true),
          item('Our pricing page', 'Web page', true),
        ],
      },
      {
        id: 'practice',
        title: 'Practice',
        opensAfter: null,
        items: [
          item('Renewal call with a tough buyer', 'Roleplay'),
          item('Ask the sales coach', 'Coach'),
        ],
      },
      {
        id: 'check',
        title: 'Check',
        opensAfter: 'Practice',
        items: [item('Pricing check', 'Assessment')],
      },
    ],
  },
  {
    id: 'new-managers',
    title: 'New managers',
    summary: 'Run good one-to-ones and give feedback people can use.',
    due: '2027-01-15',
    finishedOn: null,
    certificateAt: 80,
    modules: [
      {
        id: 'start',
        title: 'Your first weeks',
        opensAfter: null,
        items: [
          item('What changes when you lead', 'Video', true),
          item('Meet your team', 'Text', true),
          item('Plan your first month', 'Text'),
        ],
      },
      {
        id: 'talk',
        title: 'Talking with your team',
        opensAfter: null,
        items: [
          item('A good one-to-one', 'Video'),
          item('Give hard feedback', 'Roleplay'),
          item('Ask the manager coach', 'Coach'),
        ],
      },
      {
        id: 'check',
        title: 'Check',
        opensAfter: 'Talking with your team',
        items: [item('Feedback check', 'Assessment'), item('Your 90-day plan', 'Text')],
      },
    ],
  },
  {
    id: 'data-privacy',
    title: 'Data privacy basics',
    summary: 'Know what you can share, and what to do when something goes wrong.',
    due: '2027-01-29',
    finishedOn: null,
    certificateAt: null,
    modules: [
      {
        id: 'know',
        title: 'What to know',
        opensAfter: null,
        items: [item('What counts as personal data', 'Video'), item('Sharing safely', 'Text')],
      },
      {
        id: 'check',
        title: 'Check',
        opensAfter: 'What to know',
        items: [item('Privacy check', 'Assessment')],
      },
    ],
  },
  {
    id: 'product-knowledge',
    title: 'Product knowledge',
    summary: 'Explain what we sell in plain words.',
    due: null,
    finishedOn: '2026-12-12T12:00:00.000Z',
    certificateAt: null,
    modules: [
      {
        id: 'product',
        title: 'The product',
        opensAfter: null,
        items: [item('A quick tour', 'Video', true), item('Product check', 'Assessment', true)],
      },
    ],
  },
];
