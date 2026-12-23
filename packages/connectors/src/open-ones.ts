import { ConnectorError } from './types.js';

const isClosed = (err: unknown) => err instanceof ConnectorError && err.reason === 'missing_access';

/** Reads every account a sign-in opens. One that is closed to the person does not stop the others. */
export async function* fromOpenOnes<Account, Item>(
  accounts: Account[],
  read: (account: Account) => AsyncIterable<Item>,
): AsyncGenerator<Item> {
  let opened = 0;
  let closed: unknown;
  for (const account of accounts) {
    try {
      yield* read(account);
      opened += 1;
    } catch (err) {
      if (!isClosed(err)) {
        throw err;
      }
      closed = err;
    }
  }
  if (opened === 0) {
    throw closed;
  }
}
