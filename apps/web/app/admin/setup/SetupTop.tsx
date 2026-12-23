import { BrandName, type EntryBrand } from '../_entry/BrandName';
import { Progress as Trail } from './choice-styles';
import { COPY as C, STEP_COPY } from './copy';
import * as S from './setup-styles';
import { STEPS, type Screen, type Step } from './steps';

/** The list of steps says the same to a screen reader. */
export const stepOf = (step: Step): string => C.progress(STEPS.indexOf(step) + 1, STEPS.length);

function Progress({ step }: { step: Step }) {
  const current = STEPS.indexOf(step);
  return (
    <Trail aria-label={stepOf(step)}>
      {STEPS.map((item, index) => (
        <li
          key={item}
          data-done={index < current || undefined}
          aria-current={item === step ? 'step' : undefined}
        >
          <b aria-hidden="true">{index < current ? '✓' : index + 1}</b>
          <span>{STEP_COPY[item].label}</span>
        </li>
      ))}
    </Trail>
  );
}

/** The install's name or logo, and how far along setup is. */
export function SetupTop({ screen, brand }: { screen: Screen; brand: EntryBrand }) {
  return (
    <S.Top>
      <S.Bar>
        <S.Product>
          <BrandName {...brand} />
        </S.Product>
        <S.HowLong>{C.howLong}</S.HowLong>
        {screen !== 'ready' ? <S.Corner aria-hidden="true">{stepOf(screen)}</S.Corner> : null}
      </S.Bar>
      {screen !== 'ready' ? <Progress step={screen} /> : null}
    </S.Top>
  );
}
