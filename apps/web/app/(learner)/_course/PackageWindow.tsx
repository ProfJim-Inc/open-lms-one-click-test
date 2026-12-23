'use client';

import { Button } from '@open-lms/maker-ui';
import { useCallback, useState, type JSX } from 'react';
import { VisuallyHidden } from '../../admin/_ui/parts';
import type { PackageOpening } from '../_player/package-launch';
import type { CoverNote } from './package-copy';
import { Actions, Lines, Panel, PanelTitle } from './CourseView.styles';
import { Focused } from './Focused';
import { OpenLink } from './Package.styles';
import type { OpenPackageProps } from './PackageStage';
import { ProgressBar } from './ProgressBar';
import { shareOf } from './use-course';
import { useNamedOrigin } from './use-named-origin';
import { useWatch } from './use-watch';
import { useWords } from './words';

interface OpenerProps {
  opening: PackageOpening;
  onOpen: () => void;
}

function OpenIt(): JSX.Element {
  const say = useWords();
  return (
    <>
      {say('Open the course')}
      <VisuallyHidden> (opens in a new tab)</VisuallyHidden>
    </>
  );
}

/** What an address needs besides itself is posted, so it is in no history and no log. */
function OpenByForm({ opening, onOpen }: OpenerProps): JSX.Element {
  return (
    <form
      method="post"
      action={opening.url}
      target="_blank"
      rel="noopener"
      onSubmit={() => setTimeout(onOpen)}
    >
      {Object.entries(opening.form ?? {}).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      <Button type="submit" size="lg">
        <OpenIt />
      </Button>
    </form>
  );
}

function OpenByLink({ opening, onOpen }: OpenerProps): JSX.Element {
  return (
    <OpenLink
      href={opening.url}
      target="_blank"
      rel="noopener noreferrer"
      onClick={() => setTimeout(onOpen)}
    >
      <OpenIt />
    </OpenLink>
  );
}

function NotOpenedYet({ opening, onOpen }: OpenerProps): JSX.Element {
  const say = useWords();
  const Opener = opening.form === null ? OpenByLink : OpenByForm;
  return (
    <>
      <PanelTitle>{say('This course opens in a new tab')}</PanelTitle>
      <Lines>
        <p>Keep this page open and come back to it when you are done. It shows how far you are.</p>
      </Lines>
      {/* It works once, so it goes; after the press has been followed. */}
      <Opener opening={opening} onOpen={onOpen} />
    </>
  );
}

function Opened({ onAgain }: { onAgain: () => void }): JSX.Element {
  const say = useWords();
  return (
    <>
      <PanelTitle>{say('The course is open in another tab')}</PanelTitle>
      <Lines>
        <p>Your progress here is brought up to date when you come back to this page.</p>
        <p>{say('If you closed that tab, or it did not open, you can open the course again.')}</p>
      </Lines>
      <Actions>
        <Button variant="secondary" size="lg" onClick={onAgain}>
          Open it again
        </Button>
      </Actions>
    </>
  );
}

/** Launched content that must not run in a frame, or that a site of its own holds. */
export function PackageWindow({ opening, course, live }: OpenPackageProps): JSX.Element {
  const [opened, setOpened] = useState(false);
  const { stop, begin } = course;
  const close = useCallback(async (note: CoverNote) => stop(note), [stop]);
  useWatch({ opening, at: live.at, course, close });
  // For as long as this shows, as the browser reads it only once it has begun to follow the form.
  useNamedOrigin(opening.form !== null);
  const { attempt } = live.course;
  return (
    <Focused key={String(opened)}>
      <Panel>
        {opened ? (
          <Opened onAgain={begin} />
        ) : (
          <NotOpenedYet opening={opening} onOpen={() => setOpened(true)} />
        )}
        {attempt === null ? null : <ProgressBar value={shareOf(live.course)} target={null} />}
      </Panel>
    </Focused>
  );
}
