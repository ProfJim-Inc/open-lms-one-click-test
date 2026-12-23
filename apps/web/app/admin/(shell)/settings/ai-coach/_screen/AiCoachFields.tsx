'use client';

import { COACH_NAME_MAX } from '@open-lms/contracts';
import { Button, SectionCard, Switch, TextField } from '@open-lms/maker-ui';
import type { JSX } from 'react';
import * as Shared from '../../../brand/_screen/styles';
import { ChooseButton, useDrop } from '../../../brand/_screen/PictureButtons';
import { COPY } from './copy';
import * as S from './styles';
import type { AiCoachDraft } from './use-ai-coach';

/** What learners get where the organisation set nothing of its own. */
export interface InstallCoach {
  name: string;
  picture: string | null;
  url: string | null;
}

export interface AiCoachFieldsProps {
  coach: AiCoachDraft;
  install: InstallCoach;
}

function PictureField({ coach, install }: AiCoachFieldsProps): JSX.Element {
  const drop = useDrop(coach.pick);
  const picture = coach.picture ?? install.picture;
  const name = coach.draft.name.trim() || install.name;
  return (
    <Shared.Field {...drop}>
      <Shared.Label>{COPY.picture}</Shared.Label>
      <S.Portrait>
        {picture === null ? <span aria-hidden="true">{name.charAt(0)}</span> : null}
        {picture === null ? null : <img src={picture} alt={name} />}
      </S.Portrait>
      <Shared.Row>
        <ChooseButton label={COPY.choosePicture} onFile={coach.pick} />
        {coach.picture === null ? null : (
          <Button variant="tertiary" size="sm" onClick={coach.removePicture}>
            {COPY.removePicture}
          </Button>
        )}
      </Shared.Row>
      <Shared.Small>{COPY.pictureHint}</Shared.Small>
    </Shared.Field>
  );
}

function LinkField({ coach, install }: AiCoachFieldsProps): JSX.Element {
  const { draft, isBadLink } = coach;
  const address = draft.url.trim() || install.url;
  const canTry = address !== null && !isBadLink;
  return (
    <S.LinkRow>
      <TextField
        type="url"
        inputMode="url"
        label={COPY.link}
        hint={install.url === null ? COPY.linkHint : `${COPY.linkHint}. ${COPY.linkFromInstall}`}
        error={isBadLink ? COPY.badLink : undefined}
        placeholder={install.url ?? 'https://'}
        value={draft.url}
        onChange={({ target }) => coach.set({ url: target.value })}
      />
      <Button
        variant="secondary"
        disabled={!canTry}
        onClick={() => window.open(address ?? '', '_blank', 'noopener,noreferrer')}
      >
        {COPY.tryIt}
      </Button>
    </S.LinkRow>
  );
}

export function AiCoachFields({ coach, install }: AiCoachFieldsProps): JSX.Element {
  const { draft, set } = coach;
  return (
    <SectionCard title={COPY.card}>
      <S.Columns>
        <PictureField coach={coach} install={install} />
        <S.Fields>
          <Switch label={COPY.show} checked={draft.isOn} onChange={(isOn) => set({ isOn })} />
          <TextField
            label={COPY.name}
            maxLength={COACH_NAME_MAX}
            placeholder={install.name}
            value={draft.name}
            onChange={({ target }) => set({ name: target.value })}
          />
          <LinkField coach={coach} install={install} />
        </S.Fields>
      </S.Columns>
    </SectionCard>
  );
}
