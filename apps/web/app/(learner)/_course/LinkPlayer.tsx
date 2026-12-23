'use client';

import { Button, Notice } from '@open-lms/maker-ui';
import { useCallback, useEffect, useRef, useState, type FormEvent, type JSX } from 'react';
import { VisuallyHidden } from '../../admin/_ui/parts';
import { confirmFinished, isTransient } from '../_client/learner-api';
import { Actions, Lines, Panel, PanelTitle, Quiet } from './CourseView.styles';
import type { PlayerProps } from './players';
import type { LivePlayable, Playable } from './use-course';
import { useWords } from './words';

// The launch runs on the web server as the new tab opens; these reads pick up what it changed.
const READ_AFTER_MS = [1000, 3000, 8000];
const PRESS_LOCK_MS = 2000;
// The opener must not be reachable from the other site. No `noreferrer`: it makes the browser
// send `Origin: null`, which the same-origin check refuses; the redirect withholds the referrer.
// React's form type has no `rel` yet.
const NEW_TAB = { target: '_blank', rel: 'noopener' };

const RULE_LINE: Readonly<Record<string, string>> = {
  on_open: 'It counts as completed once you open it.',
  on_confirm: 'When you have read it, come back here and choose I have finished.',
};

function ruleLine(course: Playable): string {
  return course.state === 'completed'
    ? 'You can open it again whenever you like.'
    : (RULE_LINE[course.course.completion?.rule ?? ''] ?? '');
}

/** True once the server shows what the open changed: an attempt, or the completion on open. */
function settled(course: Playable): boolean {
  const onOpen = course.course.completion?.rule === 'on_open';
  return onOpen ? course.state === 'completed' : course.state !== 'not_started';
}

/** After a press on "Open the page": one tab per press, then watch for the server's word. */
function useOpening(live: LivePlayable): { opened: boolean; onSubmit: (event: FormEvent) => void } {
  const [opened, setOpened] = useState(false);
  const locked = useRef(false);
  const { refresh } = live;
  const watching = opened && !settled(live.course);
  useEffect(() => {
    if (!watching) {
      return undefined;
    }
    const read = (): void => void refresh();
    const onVisible = (): void => (document.visibilityState === 'visible' ? read() : undefined);
    const timers = READ_AFTER_MS.map((ms) => window.setTimeout(read, ms));
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', onVisible);
    return () => {
      timers.forEach((timer) => window.clearTimeout(timer));
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', onVisible);
    };
  }, [watching, refresh]);
  const onSubmit = useCallback((event: FormEvent) => {
    if (locked.current) {
      event.preventDefault();
      return;
    }
    locked.current = true;
    window.setTimeout(() => (locked.current = false), PRESS_LOCK_MS);
    setOpened(true);
  }, []);
  return { opened, onSubmit };
}

type Finish = { status: 'idle' | 'pending' | 'failed'; run: () => void };

/** "I have finished": one confirmation at a time; the completion is the server's answer. */
function useFinish(live: LivePlayable): Finish {
  const [status, setStatus] = useState<Finish['status']>('idle');
  const busy = useRef(false);
  const attemptId = live.course.attempt?.attemptId;
  const { took, fail, refresh } = live;
  const run = useCallback(() => {
    if (busy.current || attemptId === undefined) {
      return;
    }
    busy.current = true;
    setStatus('pending');
    void confirmFinished(attemptId).then(async (result) => {
      busy.current = false;
      if (result.ok) {
        took(result.data);
      } else if (result.failure.code === 'conflict') {
        await refresh();
      } else if (!isTransient(result.failure)) {
        fail(result.failure);
      }
      setStatus(!result.ok && isTransient(result.failure) ? 'failed' : 'idle');
    });
  }, [attemptId, took, fail, refresh]);
  return { status, run };
}

function OpenForm(props: {
  live: LivePlayable;
  primary: boolean;
  onSubmit: (event: FormEvent) => void;
}) {
  const { live, primary, onSubmit } = props;
  const again = live.course.state !== 'not_started';
  return (
    <form
      method="post"
      action={`/learner-api/me/courses/${live.at}/open`}
      onSubmit={onSubmit}
      {...NEW_TAB}
    >
      <Button type="submit" size="lg" variant={primary ? 'primary' : 'secondary'}>
        {again ? 'Open the page again' : 'Open the page'}
        <VisuallyHidden> (opens in a new tab)</VisuallyHidden>
      </Button>
    </form>
  );
}

/** A course that is a page on another site. It opens in a new tab and is never framed here. */
export function LinkPlayer({ live }: PlayerProps): JSX.Element {
  const say = useWords();
  const { course } = live;
  const opening = useOpening(live);
  const finish = useFinish(live);
  const host = course.course.linkHost;
  const canFinish =
    course.course.completion?.rule === 'on_confirm' && course.state === 'in_progress';
  return (
    <Panel>
      <PanelTitle>{say('This course is a page on another site')}</PanelTitle>
      <Lines>
        <p>It opens in a new tab{host === null ? '' : ` at ${host}`}.</p>
        <p>{ruleLine(course)}</p>
      </Lines>
      <Actions>
        <OpenForm live={live} primary={!canFinish} onSubmit={opening.onSubmit} />
        {canFinish ? (
          <Button size="lg" loading={finish.status === 'pending'} onClick={finish.run}>
            I have finished
          </Button>
        ) : null}
      </Actions>
      <Quiet role="status">{opening.opened ? 'The page is opening in a new tab.' : ''}</Quiet>
      {finish.status === 'failed' ? (
        <Notice tone="warning">That did not save. Try again.</Notice>
      ) : null}
    </Panel>
  );
}
