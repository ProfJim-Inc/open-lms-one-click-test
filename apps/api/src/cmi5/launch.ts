import { randomUUID } from 'node:crypto';
import { type Cmi5Launch } from '@open-lms/contracts';
import {
  type Alongside,
  type Cmi5Opening,
  type Cmi5PackageRow,
  openCmi5Launch,
} from '@open-lms/db';
import { cmi5 } from '@open-lms/standards';
import { originFor } from '../scorm/content/settings.js';
import { newToken, TOKEN_SECONDS } from '../scorm/content/token.js';
import { type ScormContent } from '../scorm/launch.js';
import { contentOff } from '../scorm/off.js';
import { onlyAu } from './course-structure.js';
import { isEarned } from './outcome.js';
import { actorOf, documentRecord, JSON_TYPE, statementRecord } from './records.js';

/** How long the content has to load and ask for its token. */
const FETCH_SECONDS = 60 * 60;

interface Launching {
  package: Cmi5PackageRow;
  launchId: string;
  userId: string;
  webOrigin: string;
  /** Where the package plays, without a slash at the end. */
  origin: string;
  now: number;
}

/** What is stored for a launch, and what only its answer holds. */
type Opened = Cmi5Opening & Omit<Cmi5Launch, 'expiresAt'>;

function begin({ package: chosen, userId, webOrigin, now }: Launching, course: cmi5.Cmi5Course) {
  const { courseId, id: packageId } = chosen;
  return cmi5.startCmi5Registration(
    {
      registration: randomUUID(),
      actor: actorOf(webOrigin, userId),
      activityIdBase: `${webOrigin}/xapi/courses/${courseId}/${packageId}`,
      course,
    },
    { now },
  );
}

/** The AU's own address, with `token` in it when its file is in the package. */
const addressOf = ({ location }: cmi5.Cmi5Au, origin: string, token: string): string =>
  location.kind === 'package'
    ? new URL(`${origin}/cmi5/play/${token}/${location.href}`).href
    : location.url;

function launchDataOf(au: cmi5.Cmi5Au, record: cmi5.Cmi5Registration, sessionId: string) {
  return cmi5.buildCmi5LaunchData({
    activityId: record.aus[0].activityId,
    actor: record.actor,
    registration: record.registration,
    sessionId,
    publisherId: au.id,
    launchMode: isEarned(record) ? 'Review' : 'Normal',
    moveOn: au.moveOn,
    masteryScore: au.masteryScore,
    launchParameters: au.launchParameters,
    entitlementKey: au.entitlementKey === null ? null : { courseStructure: au.entitlementKey },
  });
}

const issueGrant = (sessionId: string, now: number, data: cmi5.Cmi5LaunchData) =>
  cmi5.issueCmi5FetchGrant({
    sessionId,
    registration: data.registration,
    activityId: data.activityId,
    now,
    fetchLifetimeSeconds: FETCH_SECONDS,
    tokenLifetimeSeconds: TOKEN_SECONDS,
  });

const launchUrlOf = (origin: string, auUrl: string, fetchKey: string, data: cmi5.Cmi5LaunchData) =>
  cmi5.buildCmi5LaunchUrl({
    auUrl,
    endpoint: `${origin}/xapi/`,
    fetch: `${origin}/cmi5/fetch/${fetchKey}`,
    actor: data.agent,
    registration: data.registration,
    activityId: data.activityId,
  });

async function openingOf(launching: Launching, before: unknown): Promise<Opened> {
  const { package: chosen, launchId, origin, webOrigin, now } = launching;
  const course = chosen.structure as cmi5.Cmi5Course;
  const au = onlyAu(course);
  const begun = before
    ? { registration: before as cmi5.Cmi5Registration, statements: [] }
    : begin(launching, course);
  const data = launchDataOf(au, begun.registration, launchId);
  // Kept for as long as the statement is, so without the secret that opens the files.
  const launchUrl = addressOf(au, origin, '-');
  const launched = cmi5.launchCmi5Au(begun.registration, { launchData: data, launchUrl }, { now });
  const { grant, fetchKey } = await issueGrant(launchId, now, data);
  const { token, tokenHash } = newToken();
  const statements = [...begun.statements, ...launched.statements];
  const document = documentRecord(Buffer.from(JSON.stringify(data.document)), JSON_TYPE);
  return {
    registrationId: data.registration,
    record: launched.registration,
    tokenHash,
    grantId: grant.id,
    grant,
    statements: statements.map((one) => statementRecord(one, { now, webOrigin })),
    launchData: { stateId: data.stateId, document },
    launchMethod: au.launchMethod,
    launchUrl: launchUrlOf(origin, addressOf(au, origin, token), fetchKey, data),
  };
}

/** The cmi5 side of one launch. Its secrets are made here and leave only in the answer. */
export function cmi5Launch(content: ScormContent | undefined, userId: string) {
  let answer: Cmi5Launch | null = null;
  /** Opens a session for a launch of cmi5 content. Any other kind is left alone. */
  const open: Alongside = async (tx, { attempt, course, item, launchId }) => {
    if ((item ?? course).kind !== 'cmi5') {
      return;
    }
    if (!content) {
      throw contentOff('cmi5');
    }
    const { settings } = content;
    const { webOrigin } = settings;
    const launch = {
      organisationId: course.organisationId,
      userId,
      courseId: course.id,
      itemId: item?.id ?? null,
      attemptId: attempt.id,
      launchId,
      validForSeconds: TOKEN_SECONDS,
    };
    const { opening, expiresAt } = await openCmi5Launch(tx, launch, (chosen, before) => {
      const origin = originFor(settings, chosen.id);
      const launching = { package: chosen, launchId, userId, webOrigin, origin, now: Date.now() };
      return openingOf(launching, before);
    });
    const { launchUrl, launchMethod } = opening;
    answer = { launchUrl, launchMethod, expiresAt: expiresAt.toISOString() };
  };
  return { open, opened: (): Cmi5Launch | null => answer };
}
