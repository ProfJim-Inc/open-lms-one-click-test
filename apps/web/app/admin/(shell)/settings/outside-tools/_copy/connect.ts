import type { LtiToolCheck } from '@open-lms/contracts';
import type { OutsideTool } from '../_state/tool';

export const addedTitle = (name: string): string => `${name} is added`;
export const addressesTitle = (name: string): string => `Our addresses for ${name}`;
export const ADDRESSES_LEAD =
  'Enter these at the tool, so that it knows your LMS. They are for this tool only. None of them is secret.';

type Platform = OutsideTool['platform'];
export const ADDRESSES: readonly { part: keyof Platform; label: string; copy: string }[] = [
  { part: 'issuer', label: 'Issuer, or platform ID', copy: 'Copy issuer' },
  { part: 'clientId', label: 'Client ID', copy: 'Copy client ID' },
  { part: 'deploymentId', label: 'Deployment ID', copy: 'Copy deployment ID' },
  {
    part: 'authenticationUrl',
    label: 'Sign-in address, or authentication request URL',
    copy: 'Copy sign-in address',
  },
  { part: 'tokenUrl', label: 'Token address, or access token URL', copy: 'Copy token address' },
  { part: 'jwksUrl', label: 'Key address, or public keyset URL', copy: 'Copy key address' },
];

export const testTitle = (name: string): string => `Test ${name}`;
export const TEST = {
  lead: 'Your server calls the login address and the key address of the tool, as they are saved.',
  submit: 'Test now',
  again: 'Test again',
  busy: 'Testing',
  limits:
    'This shows that the addresses answer. Whether the tool knows your LMS shows only when a learner opens a course with it.',
  good: 'Works',
  bad: 'Check this',
} as const;

export interface Finding {
  good: boolean;
  text: string;
}

const NO_RESULTS = 'Until this is right, learners can open the tool, but its results are refused.';

export const LOGIN: Readonly<Record<LtiToolCheck['login'], Finding>> = {
  answers: { good: true, text: 'The login address answers.' },
  not_found: {
    good: false,
    text: 'There is no page at the login address. Look for a typing mistake.',
  },
  unreachable: {
    good: false,
    text: 'The login address does not answer your server. If learners can reach it and your server cannot, the tool may still open.',
  },
  not_allowed: {
    good: false,
    text: 'The login address leads to your own server, or to an address it never calls.',
  },
};

export const KEY: Readonly<Record<LtiToolCheck['key'], Finding>> = {
  usable: { good: true, text: 'The key address gives a key we can use.' },
  pasted: { good: true, text: 'The key was pasted, and was checked when it was saved.' },
  no_usable_key: {
    good: false,
    text: `The key address answers, but not with a key we can use. ${NO_RESULTS}`,
  },
  unreachable: { good: false, text: `The key address does not answer. ${NO_RESULTS}` },
  not_allowed: {
    good: false,
    text: `The key address leads to your own server, or to an address it never calls. ${NO_RESULTS}`,
  },
};
