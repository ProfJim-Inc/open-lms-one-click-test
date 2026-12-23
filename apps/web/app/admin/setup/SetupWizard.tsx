'use client';

import type { Permission, Setup } from '@open-lms/contracts';
import { ArrowRightIcon, Button, Notice, TextField } from '@open-lms/maker-ui';
import { useEffect, useRef, type RefObject } from 'react';
import type { EntryBrand } from '../_entry/BrandName';
import { ADMIN_HOME } from '../_menu/menu';
import { BAR, useDoubleTapGuard } from '../_ui/useDoubleTapGuard';
import { CHOICES, COPY as C, STEP_COPY } from './copy';
import { rememberVisit } from './first-visit';
import { Ready } from './Ready';
import * as S from './setup-styles';
import { SetupTop, stepOf } from './SetupTop';
import { Choice, Choices, Words } from './choice-styles';
import { addressOf, goTo, STEPS, type Screen, type Step } from './steps';
import { advance, useWizard, type Wizard } from './useWizard';

function NameField({ wizard }: { wizard: Wizard }) {
  const input = useRef<HTMLInputElement>(null);
  const invalid = wizard.problem === 'name';
  useEffect(() => {
    if (invalid) {
      input.current?.focus();
    }
  }, [invalid]);
  return (
    <S.Field>
      <TextField
        ref={input}
        size="lg"
        label={C.name}
        name="name"
        required
        autoComplete="organization"
        hint={C.hint}
        error={invalid ? <span role="alert">{C.invalidName}</span> : undefined}
        value={wizard.draft.name}
        disabled={wizard.busy}
        onChange={(event) => wizard.edit({ ...wizard.draft, name: event.target.value })}
      />
    </S.Field>
  );
}

function Answers({ step, wizard }: { step: Step; wizard: Wizard }) {
  if (step === 'name') {
    return <NameField wizard={wizard} />;
  }
  const key = step === 'sign-in' ? 'signIn' : step;
  const { draft, edit, busy } = wizard;
  return (
    <Choices role="radiogroup" aria-labelledby="setup-question">
      {CHOICES[key].map(({ id, title, text, picture }, index) => (
        <Choice key={id}>
          {picture ? <img src={picture} alt="" /> : null}
          <Words>
            <strong id={`label-${id}`}>{title}</strong>
            <span id={`detail-${id}`}>{text}</span>
            {index === 0 ? <em id="recommended">{C.recommended}</em> : null}
          </Words>
          <input
            type="radio"
            name={key}
            value={id}
            aria-labelledby={`label-${id}`}
            aria-describedby={`detail-${id}${index === 0 ? ' recommended' : ''}`}
            disabled={busy}
            checked={draft.choices[key] === id}
            onChange={() => edit({ ...draft, choices: { ...draft.choices, [key]: id } })}
          />
        </Choice>
      ))}
    </Choices>
  );
}

function SaveMessage({ problem }: Pick<Wizard, 'problem'>) {
  const alert = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (problem) {
      alert.current?.focus();
    }
  }, [problem]);
  if (!problem || problem === 'name') {
    return <S.Lead>{C.beforeSave}</S.Lead>;
  }
  return (
    <div ref={alert} role="alert" tabIndex={-1}>
      <Notice tone="warning">
        {C[problem]}
        {problem === 'conflict' ? (
          <S.Reload href={addressOf('sign-in')}>{C.reload}</S.Reload>
        ) : null}
      </Notice>
    </div>
  );
}

function Buttons({ step, wizard }: { step: Step; wizard: Wizard }) {
  const previous = STEPS[STEPS.indexOf(step) - 1];
  const { busy, problem } = wizard;
  const last = step === 'content';
  return (
    <S.Footer {...{ [BAR]: true }}>
      <S.Back
        href={previous ? addressOf(previous) : ADMIN_HOME}
        aria-disabled={busy || undefined}
        onNavigate={(event) => {
          if (previous || busy) {
            event.preventDefault();
          }
          if (previous && !busy) {
            goTo(previous);
          }
        }}
      >
        {C.back}
      </S.Back>
      <Button
        type="submit"
        size="lg"
        disabled={busy || (last && problem === 'conflict')}
        loading={busy}
        busyLabel={C.saving}
        endIcon={
          last ? undefined : (
            <S.Arrow>
              <ArrowRightIcon />
            </S.Arrow>
          )
        }
      >
        {last ? C.finish : C.continue}
      </Button>
    </S.Footer>
  );
}

/** Announce each new question, without stealing focus on the first paint. */
function useHeadingFocus(
  screen: Screen,
  invalidName: boolean,
): RefObject<HTMLHeadingElement | null> {
  const title = useRef<HTMLHeadingElement>(null);
  const shown = useRef(screen);
  useEffect(() => {
    if (shown.current !== screen && !invalidName) {
      title.current?.focus();
    }
    shown.current = screen;
  }, [screen, invalidName]);
  return title;
}

interface WizardProps {
  organisationId: string;
  initial: Setup;
  permissions: Permission[];
  brand: EntryBrand;
}

export function SetupWizard({ organisationId, initial, permissions, brand }: WizardProps) {
  const wizard = useWizard(organisationId, initial);
  const { screen, saved, problem } = wizard;
  const guard = useDoubleTapGuard(screen);
  // Someone who came here on their own must not be brought back by Home.
  useEffect(() => rememberVisit(organisationId), [organisationId]);
  const heading = useHeadingFocus(screen, screen === 'name' && problem === 'name');
  return (
    <S.Page onClickCapture={guard}>
      <SetupTop screen={screen} brand={brand} />
      {screen === 'ready' ? (
        <Ready saved={saved} permissions={permissions} heading={heading} />
      ) : (
        <S.Form
          data-step={screen}
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            advance(wizard);
          }}
        >
          <S.Main>
            <S.Eyebrow aria-hidden="true">{stepOf(screen)}</S.Eyebrow>
            <S.Title ref={heading} id="setup-question" tabIndex={-1}>
              {STEP_COPY[screen].title}
            </S.Title>
            <Answers step={screen} wizard={wizard} />
            {screen === 'content' ? <SaveMessage problem={problem} /> : null}
          </S.Main>
          <Buttons step={screen} wizard={wizard} />
        </S.Form>
      )}
    </S.Page>
  );
}
