'use client';

import type { JSX } from 'react';
import { Lines, Panel, PanelTitle } from './CourseView.styles';
import { useWords } from './words';

/** A kind of course this page has no player for yet. It says so and starts nothing. */
export function NoPlayerYet(): JSX.Element {
  const say = useWords();
  return (
    <Panel>
      <PanelTitle>{say('This course cannot be opened here yet')}</PanelTitle>
      <Lines>
        <p>You are still enrolled, and anything you have done in it is saved.</p>
        <p>Ask the person who runs your courses how to open it.</p>
      </Lines>
    </Panel>
  );
}
