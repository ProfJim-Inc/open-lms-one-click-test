'use client';

import { CheckIcon } from '@open-lms/maker-ui';
import type { JSX } from 'react';
import { NEW_COPY, STEP_NAME, stepCount } from './new-copy';
import { STEPS, type Step } from './steps';
import * as S from './steps-styles';

export interface StepsProps {
  current: Step;
  onGo: (step: Step) => void;
}

/** Where someone is in the three steps: links between them where there is room, words on a phone. */
export function Steps({ current, onGo }: StepsProps): JSX.Element {
  const at = STEPS.indexOf(current);
  return (
    <S.Nav aria-label={NEW_COPY.steps}>
      <S.Wide>
        {STEPS.map((step, index) => (
          <li key={step}>
            <S.StepButton
              type="button"
              aria-current={step === current ? 'step' : undefined}
              data-reached={index <= at || undefined}
              onClick={() => onGo(step)}
            >
              <span aria-hidden="true">{index < at ? <CheckIcon size={14} /> : index + 1}</span>
              {STEP_NAME[step]}
            </S.StepButton>
          </li>
        ))}
      </S.Wide>
      <S.Narrow>
        <p>
          <b>{STEP_NAME[current]}</b>
          <span>{stepCount(at + 1, STEPS.length)}</span>
        </p>
        <S.Bars aria-hidden="true">
          {STEPS.map((step, index) => (
            <i key={step} data-reached={index <= at || undefined} />
          ))}
        </S.Bars>
      </S.Narrow>
    </S.Nav>
  );
}
