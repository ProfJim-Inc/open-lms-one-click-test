'use client';

import type { AttemptProgress } from '@open-lms/contracts';
import { useCallback } from 'react';
import type { MyItem, MyOutline } from '../../_api/my-outline';
import { launchItem, readOutline, type ClientResult } from '../_client/learner-api';
import { itemsOf, placeOf, playableOf, withAttemptAt } from './outline-model';
import type { LivePlayable, Playable } from './use-course';
import { useLive, type Live, type Refusal } from './use-live';

const NOT_FOUND = 'not_found';
const GONE = 'item_not_found';

const stateOf = (outline: MyOutline): string =>
  [outline, ...itemsOf(outline)].map(({ state }) => state).join();

/** A course made of modules on screen, with how far the learner is in each item. */
export function useOutline(source: MyOutline): Live<MyOutline> {
  const { courseId } = source;
  const read = useCallback(() => readOutline(courseId), [courseId]);
  return useLive(source, read, stateOf);
}

function itemOf(result: ClientResult<MyOutline>, itemId: string): ClientResult<Playable> {
  if (!result.ok) {
    return result;
  }
  const place = placeOf(result.data, itemId);
  return place === null
    ? { ok: false, failure: { code: NOT_FOUND, status: 404, requestId: null } }
    : { ok: true, data: playableOf(result.data, place.item) };
}

/** One item of it, for a player: what the server says of the item goes into the outline too. */
export function useItem(live: Live<MyOutline>, item: MyItem): LivePlayable {
  const { now, change, refresh, fail } = live;
  const { courseId } = now;
  const itemId = item.id;
  const launch = useCallback(() => launchItem(courseId, itemId), [courseId, itemId]);
  const read = useCallback(
    async () => itemOf(await readOutline(courseId), itemId),
    [courseId, itemId],
  );
  const took = useCallback(
    (attempt: AttemptProgress) => change((outline) => withAttemptAt(outline, itemId, attempt)),
    [change, itemId],
  );
  const failed = useCallback(
    (failure: Refusal) => fail(failure.code === NOT_FOUND ? { ...failure, code: GONE } : failure),
    [fail],
  );
  const at = `${courseId}/items/${itemId}`;
  return { course: playableOf(now, item), at, launch, read, took, refresh, fail: failed };
}
