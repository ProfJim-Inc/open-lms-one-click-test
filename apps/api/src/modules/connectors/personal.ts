import { createHash, randomBytes } from 'node:crypto';
import {
  type PersonalProvider,
  type ProviderApp,
  type RecordConnector,
  type TokenRenewed,
} from '@open-lms/connectors';
import {
  findApp,
  resealApp,
  startSignIn,
  takeSignIn,
  type ConnectorProblem,
  type Database,
  type SignInOwner,
} from '@open-lms/db';
import { type Connectors } from './settings.js';

const FINISH_MS = 25_000;
const REVOKE_MS = 5000;

const randomWord = (): string => randomBytes(32).toString('base64url');
const sha256 = (text: string) => createHash('sha256').update(text);

export const personalProvider = (
  { personal }: Connectors,
  id: string,
): PersonalProvider | undefined => personal?.providers.find((provider) => provider.id === id);

/** The organisation's app at a provider, or undefined when none is saved or it cannot be opened. */
async function appFor(
  db: Database,
  { box }: Connectors,
  organisationId: string,
  provider: string,
): Promise<ProviderApp | undefined> {
  const saved = await findApp(db, organisationId, provider);
  if (!saved) {
    return undefined;
  }
  const owner = { organisationId, provider, use: 'app' } as const;
  const clientSecret = box.open(saved, owner);
  if (clientSecret === undefined) {
    return undefined;
  }
  if (box.isOld(saved)) {
    await resealApp(db, organisationId, saved, box.seal(clientSecret, owner));
  }
  return { clientId: saved.clientId, clientSecret };
}

/** One person's account, ready to read with the token they gave. */
export async function openOwn(
  db: Database,
  connectors: Connectors,
  { organisationId, provider: id }: { organisationId: string; provider: string },
  { token, renewed }: { token: string; renewed: TokenRenewed },
): Promise<RecordConnector | ConnectorProblem> {
  const provider = personalProvider(connectors, id);
  if (!provider) {
    return 'unavailable';
  }
  const app = await appFor(db, connectors, organisationId, id);
  return app ? provider.open(app, token, renewed) : 'app_refused';
}

/** The address a person signs in at, or undefined when their organisation has no usable app. */
export async function beginSignIn(
  db: Database,
  connectors: Connectors,
  person: SignInOwner,
  provider: PersonalProvider,
): Promise<string | undefined> {
  const app = await appFor(db, connectors, person.organisationId, provider.id);
  if (!app || !connectors.personal) {
    return undefined;
  }
  const state = randomWord();
  const verifier = randomWord();
  const sealed = connectors.box.seal(verifier, {
    ...person,
    provider: provider.id,
    use: 'sign_in',
  });
  const stateHash = sha256(state).digest('hex');
  await startSignIn(db, person, { provider: provider.id, stateHash, ...sealed });
  return provider.signInUrl({
    clientId: app.clientId,
    returnUrl: connectors.personal.returnUrl,
    state,
    challenge: sha256(verifier).digest('base64url'),
  });
}

export interface Finished {
  provider: PersonalProvider;
  /** Throws `ConnectorError` when the provider does not give a token that can read. */
  token: () => Promise<string>;
}

/** The sign-in a person came back from; undefined when it is not theirs, too old or used. */
export async function resumeSignIn(
  db: Database,
  connectors: Connectors,
  person: SignInOwner,
  { state, code }: { state: string; code: string },
): Promise<Finished | undefined> {
  const taken = await takeSignIn(db, person, sha256(state).digest('hex'));
  const provider = taken && personalProvider(connectors, taken.provider);
  if (!provider || !connectors.personal) {
    return undefined;
  }
  const owner = { ...person, provider: provider.id, use: 'sign_in' } as const;
  const verifier = connectors.box.open(taken, owner);
  const app = await appFor(db, connectors, person.organisationId, provider.id);
  if (!verifier || !app) {
    return undefined;
  }
  const { returnUrl } = connectors.personal;
  const token = async () => {
    const signal = AbortSignal.timeout(FINISH_MS);
    let lasting = await provider.finish(app, { code, verifier, returnUrl }, signal);
    const renewed: TokenRenewed = async (next) => {
      lasting = next;
    };
    await provider.open(app, lasting, renewed).check(signal);
    return lasting;
  };
  return { provider, token };
}

/** Asks the provider to forget a token. Ours is deleted already, so a failure changes nothing. */
export async function forgetToken(
  db: Database,
  connectors: Connectors,
  { organisationId, provider: id }: { organisationId: string; provider: string },
  token: string | undefined,
): Promise<boolean> {
  const provider = personalProvider(connectors, id);
  if (!provider || token === undefined) {
    return false;
  }
  const app = await appFor(db, connectors, organisationId, id);
  return provider.revoke(token, AbortSignal.timeout(REVOKE_MS), app).then(
    () => true,
    () => false,
  );
}
