import { CONNECTED } from '../_connections/connection-copy';
import type { Connector, SkillProgress, Upskill, UpskillItem } from './model';

/** Invented data, to see the screens before they are connected to the API. */
const practice = (title: string, date: string, score: number) => ({
  id: `${date}-${title}`,
  title,
  date,
  score,
});

export const SAMPLE_SKILLS: readonly SkillProgress[] = [
  {
    id: 'lead-generation',
    title: 'Lead generation',
    level: 2,
    target: 4,
    practice: {
      sessions: 3,
      average: 13,
      improvement: 12,
      recent: [
        practice('First call with a new lead', '2026-12-03', 8),
        practice('Cold call to a busy manager', '2026-12-09', 12),
        practice('Follow-up after an event', '2026-12-16', 20),
      ],
    },
  },
  {
    id: 'discovery-calls',
    title: 'Discovery calls',
    level: 1,
    target: 3,
    practice: {
      sessions: 1,
      average: 0,
      improvement: null,
      recent: [practice('Finding the real problem', '2026-12-11', 0)],
    },
  },
  { id: 'closing-deals', title: 'Closing deals', level: null, target: 3, practice: null },
  {
    id: 'sales-operations',
    title: 'Sales operations',
    level: 3,
    target: null,
    practice: {
      sessions: 5,
      average: 41,
      improvement: 18,
      recent: [
        practice('Clean up the pipeline', '2026-11-24', 32),
        practice('Plan the week with your manager', '2026-12-01', 38),
        practice('Forecast review', '2026-12-05', 41),
        practice('Hand over a new account', '2026-12-12', 46),
        practice('Quarter-end review', '2026-12-18', 50),
      ],
    },
  },
];

const connector = (id: string, name: string, text: string, connected = false): Connector => ({
  id,
  name,
  text,
  logo: `/connectors/${id}.svg`,
  connected,
  state: connected ? CONNECTED : null,
  detail: null,
  reconnect: false,
  reading: false,
});

export const SAMPLE_CONNECTORS: readonly Connector[] = [
  connector('hubspot', 'HubSpot', 'Your deals and calls'),
  connector('slack', 'Slack', 'Your team conversations', true),
  connector('google-calendar', 'Google Calendar', 'Your meetings', true),
  connector('gmail', 'Gmail', 'Recent email'),
  connector('notion', 'Notion', 'Your notes and pages'),
  connector('github', 'GitHub', 'Your pull requests'),
];

const helps = (title: string, text: string | null, href = '/play'): UpskillItem => ({
  id: title,
  title,
  text,
  href,
});
const COACH = helps('Sales coach', 'Talk it through', '/coach');
const ONBOARDING = helps('Sales onboarding', '6 items', '/courses/sales-onboarding');

export const SAMPLE_UPSKILL: readonly Upskill[] = [
  {
    id: 'lead-generation',
    title: 'Lead generation',
    standing: { level: 2, target: 4 },
    courses: [ONBOARDING],
    coaches: [COACH],
    roleplays: [
      helps('First call with a new lead', '5 minutes'),
      helps('Cold call to a busy manager', '5 minutes'),
      helps('Follow-up after an event', '8 minutes'),
    ],
    assessments: [helps('Lead generation check', '10 questions')],
  },
  {
    id: 'discovery-calls',
    title: 'Discovery calls',
    standing: { level: 1, target: 3 },
    courses: [ONBOARDING],
    coaches: [COACH],
    roleplays: [helps('Finding the real problem', '8 minutes')],
    assessments: [],
  },
  {
    id: 'closing-deals',
    title: 'Closing deals',
    standing: { level: null, target: 3 },
    courses: [ONBOARDING, helps('Product knowledge', '2 items', '/courses/product-knowledge')],
    coaches: [COACH],
    roleplays: [helps('Renewal call with a tough buyer', '10 minutes')],
    assessments: [helps('Pricing check', '8 questions')],
  },
  {
    id: 'sales-operations',
    title: 'Sales operations',
    standing: { level: 3, target: null },
    courses: [helps('New managers', '8 items', '/courses/new-managers')],
    coaches: [COACH],
    roleplays: [helps('Forecast review', '8 minutes'), helps('Quarter-end review', '10 minutes')],
    assessments: [],
  },
];
