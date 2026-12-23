import type { SetupChoices } from '@open-lms/contracts';
import type { Step } from './steps';

export const COPY = {
  title: 'Set up your LMS',
  noAccess: 'No access',
  howLong: 'Setup · a few minutes',
  name: 'Organisation name',
  hint: 'Use up to 80 characters.',
  invalidName: 'Enter an organisation name of 1 to 80 characters without tabs or line breaks.',
  recommended: 'Recommended',
  back: 'Back',
  continue: 'Continue',
  finish: 'Finish setup',
  saving: 'Saving…',
  beforeSave:
    'This saves your organisation’s name and your choices. It does not connect a sign-in provider, sync people or import content.',
  conflict:
    'Setup has changed. Your answers are still here. Loading the latest setup will replace them.',
  reload: 'Load latest setup',
  failed: 'We could not confirm that setup was saved. Your answers are still here. Try again.',
  refused:
    'We could not confirm your access. Check that you are signed in to the right organisation, then try again.',
  ready: (name: string) => `Setup saved for ${name}`,
  nextSteps:
    'Connecting a sign-in provider, syncing people and importing content are separate steps.',
  home: 'Go to admin home',
  edit: 'Back to setup',
  reviewPeople: 'Review people',
  addPerson: 'Add a person',
  askToImport: 'Ask someone who can add people to import your CSV.',
  openSignIn: 'Open sign-in settings',
  linkCourse: 'Add a course from a link',
  newCourse: 'Create a course',
  progress: (at: number, total: number) => `Step ${at} of ${total}`,
};

export const STEP_COPY: Record<Step, { label: string; title: string }> = {
  'sign-in': { label: 'Sign-in', title: 'How should people sign in?' },
  name: { label: 'Name', title: 'Name your organisation' },
  people: { label: 'People', title: 'How should people get in?' },
  content: { label: 'Content', title: 'What do you want to start with?' },
};

interface Choice<T> {
  id: T;
  title: string;
  text: string;
  next: string;
  /** Shown above the words, or beside them on a phone. */
  picture?: string;
}

type Options = { [K in keyof SetupChoices]: Choice<SetupChoices[K]>[] };

/** The first choice is the suggested starting point when nothing is saved yet. */
export const CHOICES: Options = {
  signIn: [
    {
      id: 'company',
      title: 'Company sign-in',
      text: 'Use a work account with a provider such as Okta or Microsoft Entra ID.',
      next: 'Set up company sign-in in Keycloak with your identity provider. Then choose what each group may do.',
    },
    {
      id: 'google',
      title: 'Google',
      text: 'People use their Google work account.',
      next: 'Set up Google Workspace as a sign-in provider in Keycloak.',
    },
    {
      id: 'password',
      title: 'Email and password',
      text: 'People sign in with their email address and a password.',
      next: 'Manage email and password sign-in in Keycloak.',
    },
  ],
  people: [
    {
      id: 'sync',
      title: 'Sync from HR',
      text: 'Keep your list of people up to date with an HR system that supports SCIM.',
      next: 'Create a token under Account sync (SCIM) in sign-in settings. Give your HR system the token and the SCIM address.',
    },
    {
      id: 'first-sign-in',
      title: 'Link on first sign-in',
      text: 'Match people by their verified email address when they first sign in.',
      next: 'Add each person first. Their verified email links their account when they sign in.',
    },
    {
      id: 'csv',
      title: 'Upload a CSV',
      text: 'Start with a list of names and email addresses.',
      next: 'Open People and choose Import CSV. There is an example file to start from.',
    },
  ],
  content: [
    {
      id: 'bring',
      title: 'Bring what you have',
      picture: '/entry/bring.webp',
      text: 'Start with a page, video or PDF you already have online.',
      next: 'Use a link to add an existing page, video or PDF to a course.',
    },
    {
      id: 'upload',
      title: 'Upload files',
      picture: '/entry/upload.webp',
      text: 'Start with a video, a SCORM package or a cmi5 (xAPI) package.',
      next: 'Upload videos to a course if your LMS has file storage, and SCORM or cmi5 packages if it also has a content host.',
    },
    {
      id: 'empty',
      title: 'Start empty',
      picture: '/entry/empty.webp',
      text: 'Build your first course when you are ready.',
      next: 'Create your first course when you are ready.',
    },
  ],
};
