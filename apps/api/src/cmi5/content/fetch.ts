import { type RequestHandler } from 'express';
import { changeCmi5Session, type Cmi5LaunchSession, type Database } from '@open-lms/db';
import { cmi5 } from '@open-lms/standards';
import { type AtOnce } from '../../scorm/content/at-once.js';
import { isOpen } from './caller.js';

type Request = Pick<cmi5.RedeemCmi5FetchGrantOptions, 'method' | 'fetchKey'>;

const redeem = (session: Cmi5LaunchSession | undefined, request: Request) => {
  const now = Date.now();
  const mayGoOn = session !== undefined && session.refusal === undefined;
  return cmi5.redeemCmi5FetchGrant(session?.grant as cmi5.Cmi5FetchGrant | undefined, {
    ...request,
    now,
    sessionOpen: mayGoOn && isOpen(session, now),
  });
};

/** Gives the content of a launch its token, once. Everything else it may do needs that token. */
export function answerFetch(db: Database, turns: AtOnce): RequestHandler {
  return async (req, res) => {
    const request = { method: req.method, fetchKey: String(req.params.key) };
    const grantId = cmi5.cmi5FetchGrantId(request.fetchKey);
    const answer =
      req.method === 'POST' && grantId !== undefined
        ? await turns(grantId, () =>
            changeCmi5Session(db, grantId, async (session) => {
              const redeemed = await redeem(session, request);
              const { grant } = redeemed;
              return { answer: redeemed, changes: grant && { grant } };
            }),
          )
        : await redeem(undefined, request);
    res.status(answer.status).set(answer.headers);
    if (answer.body) {
      res.json(answer.body);
    } else {
      res.end();
    }
  };
}
