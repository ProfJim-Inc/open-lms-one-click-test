import express, { type NextFunction, type Request, type Response, type Router } from 'express';
import {
  findLtiAccess,
  findLtiLineItem,
  listLtiLineItems,
  recordLtiScore,
  type LineItemRow,
  type ScoreRecord,
  type ScoreRecordResult,
  type ToolAccess,
} from '@open-lms/db';
import { lti } from '@open-lms/standards';
import { type LtiContext } from './context.js';
import { bearerOf, hashOf, UUID } from './http.js';

const readScoreBody = express.json({ limit: '64kb', type: lti.MEDIA_TYPES.score });
const DEFAULT_LIMIT = 100;
// Only a newer score replaces one, so a time far ahead would shut out every later score.
const MAX_AHEAD_MS = 5 * 60_000;

const accessOf = (res: Response): ToolAccess => res.locals.ltiAccess as ToolAccess;

function refuseToken(res: Response, status: number, error: string): void {
  res.status(status).set('WWW-Authenticate', `Bearer error="${error}"`).json({ error });
}

/** Every grade service request carries a token from `/lti/token` with the scope it needs. */
const requireScope =
  (ctx: () => LtiContext, scopes: readonly string[]) =>
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    const token = bearerOf(req);
    const access = token && (await findLtiAccess(ctx().db(), hashOf(token)));
    if (!access) {
      refuseToken(res, 401, 'invalid_token');
      return;
    }
    if (!scopes.some((scope) => access.scopes.includes(scope))) {
      refuseToken(res, 403, 'insufficient_scope');
      return;
    }
    res.locals.ltiAccess = access;
    next();
  };

function lineItemOf(ctx: LtiContext, row: LineItemRow) {
  return {
    id: `${ctx.settings.publicUrl}/lti/line-items/${row.id}`,
    label: row.label,
    scoreMaximum: row.scoreMaximum,
    resourceLinkId: row.courseId,
  };
}

async function listItems(ctx: LtiContext, req: Request, res: Response): Promise<void> {
  const query = lti.LineItemQuery.safeParse(req.query);
  if (!query.success) {
    res.status(400).json({ error: 'invalid_request' });
    return;
  }
  // The container is the context's: the course, which is also the one resource link in it. This
  // platform keeps one line item per course and tool, and no resource ids or tags on them.
  const contextId = req.params.contextId as string;
  const { resource_link_id: resourceLinkId, resource_id: resourceId, tag, limit } = query.data;
  const none =
    !UUID.test(contextId) || resourceId || tag || (resourceLinkId ?? contextId) !== contextId;
  const rows = none
    ? []
    : await listLtiLineItems(ctx.db(), accessOf(res), {
        resourceLinkId: contextId,
        limit: limit ?? DEFAULT_LIMIT,
      });
  res.type(lti.MEDIA_TYPES.lineItems).send(JSON.stringify(rows.map((row) => lineItemOf(ctx, row))));
}

async function oneItem(ctx: LtiContext, req: Request, res: Response): Promise<void> {
  const id = req.params.lineItemId as string;
  const row = UUID.test(id) ? await findLtiLineItem(ctx.db(), accessOf(res), id) : undefined;
  if (!row) {
    res.status(404).json({ error: 'not_found' });
    return;
  }
  res.type(lti.MEDIA_TYPES.lineItem).send(JSON.stringify(lineItemOf(ctx, row)));
}

// A refused score names why in a few words; nothing about the person is said back.
const SCORE_ANSWER: Record<ScoreRecordResult, [number, string?]> = {
  recorded: [204],
  stale: [204],
  no_line_item: [404, 'There is no such line item'],
  unknown_person: [400, 'userId is not a person this tool was launched for'],
  not_enrolled: [403, 'The person is no longer enrolled in this course'],
};

const recordOf = (lineItemId: string, score: lti.Score): ScoreRecord => ({
  lineItemId,
  subject: score.userId,
  scoreGiven: score.scoreGiven ?? null,
  scoreMaximum: score.scoreMaximum ?? null,
  comment: score.comment ?? null,
  timestamp: score.timestamp,
  activityProgress: score.activityProgress,
  gradingProgress: score.gradingProgress,
  completed: lti.scoreOutcome(score).completed,
});

async function postScore(ctx: LtiContext, req: Request, res: Response): Promise<void> {
  if (!req.is(lti.MEDIA_TYPES.score)) {
    res.status(415).json({ error: `Send ${lti.MEDIA_TYPES.score}` });
    return;
  }
  const read = lti.readScore(req.body);
  const id = req.params.lineItemId as string;
  if (!read.ok || !UUID.test(id)) {
    res
      .status(read.ok ? 404 : 400)
      .json({ error: read.ok ? 'not_found' : read.problems.join('; ') });
    return;
  }
  const { score } = read;
  if (Date.parse(score.timestamp) > Date.now() + MAX_AHEAD_MS) {
    res.status(400).json({ error: 'timestamp is in the future' });
    return;
  }
  const result = await recordLtiScore(ctx.db(), accessOf(res), recordOf(id, score));
  const [status, error] = SCORE_ANSWER[result];
  if (error) {
    res.status(status).json({ error });
  } else {
    res.status(status).end();
  }
}

export function registerGradeEndpoints(router: Router, ctx: () => LtiContext): void {
  const read = requireScope(ctx, [lti.AGS_SCOPES.lineItemReadOnly, lti.AGS_SCOPES.lineItem]);
  const score = requireScope(ctx, [lti.AGS_SCOPES.score]);
  router.get('/contexts/:contextId/line-items', read, (req, res) => listItems(ctx(), req, res));
  router.get('/line-items/:lineItemId', read, (req, res) => oneItem(ctx(), req, res));
  router.post('/line-items/:lineItemId/scores', score, readScoreBody, (req, res) =>
    postScore(ctx(), req, res),
  );
}
