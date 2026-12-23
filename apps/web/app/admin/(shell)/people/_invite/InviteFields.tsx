'use client';

import { INVITE_LIMITS } from '@open-lms/contracts';
import {
  Notice,
  RemoteSearchSelect,
  Select,
  TextArea,
  type RemotePage,
  type RemotePageRequest,
  type SelectOption,
} from '@open-lms/maker-ui';
import { useEffect, useRef, type JSX, type RefObject } from 'react';
import { VisuallyHidden } from '../../../_ui/parts';
import { useUnitPages } from '../../roles/_units/useUnitPages';
import * as C from '../_copy/invites';
import { giveRoleMessage, LEARNER, LEARNER_ALLOWS, roleLabel } from '../_copy/roles';
import type { InviteSetup } from './setup';
import * as S from './styles';
import { LEARNER_VALUE, type InviteForm } from './useInviteForm';

// The select has no way to empty itself, so "no team" is a choice at the top of the list.
const NO_TEAM = 'none';
// Room for a hundred addresses with their separators, each as long as the API takes.
const TEXT_LIMIT = INVITE_LIMITS.emails * (INVITE_LIMITS.entry + 1);

const LEARNER_OPTION: SelectOption = {
  value: LEARNER_VALUE,
  label: LEARNER,
  description: LEARNER_ALLOWS,
};

/** The teams page by page, with "no team" above the first of them until something is typed. */
function useTeamChoices(): (request: RemotePageRequest) => Promise<RemotePage> {
  const loadUnits = useUnitPages();
  return async (request) => {
    const teams = await loadUnits(request);
    const first = request.page === 1 && request.query.trim() === '';
    const none = first ? [{ value: NO_TEAM, label: C.TEAM_NONE }] : [];
    return { ...teams, options: [...none, ...teams.options] };
  };
}

interface FieldProps {
  form: InviteForm;
}

/** The one field for every address, with a count of what was read from it as it is typed. */
function EmailsField({
  form,
  field,
}: FieldProps & { field: RefObject<HTMLTextAreaElement | null> }): JSX.Element {
  const { valid, invalid } = form.parsed;
  const count = valid.length > 0 || invalid.length > 0 ? C.countCopy(valid.length) : null;
  return (
    <S.FieldGroup>
      <TextArea
        ref={field}
        label={C.EMAILS_LABEL}
        hint={count ?? C.EMAILS_HINT}
        error={form.state.errors.emails ?? form.check.blockedWhy}
        value={form.text}
        rows={2}
        // Its tallest is set on the textarea, which a dragged surface would outgrow.
        resize="none"
        maxLength={TEXT_LIMIT}
        autoComplete="off"
        autoCapitalize="none"
        spellCheck={false}
        onChange={(event) => form.setText(event.target.value)}
      />
      <VisuallyHidden role="status">{count ?? ''}</VisuallyHidden>
      {/* With no address to invite, the field's own error already says what is wrong. */}
      {form.check.wrong.length > 0 && valid.length > 0 ? (
        <Notice tone="warning">{C.notValidCopy(form.check.wrong)}</Notice>
      ) : null}
    </S.FieldGroup>
  );
}

function RoleField({ form, setup }: FieldProps & { setup: InviteSetup }): JSX.Element {
  const given = setup.roles.map((role) => ({
    value: role,
    label: roleLabel(role),
    description: giveRoleMessage(role),
  }));
  const onlyLearners = given.length === 0;
  return (
    <Select
      label={C.ROLE_LABEL}
      options={[LEARNER_OPTION, ...given]}
      value={form.role}
      readOnly={onlyLearners}
      hint={onlyLearners ? C.ONLY_LEARNERS : undefined}
      error={form.state.errors.role}
      onChange={form.setRole}
    />
  );
}

function TeamField({ form, setup }: FieldProps & { setup: InviteSetup }): JSX.Element | null {
  const loadTeams = useTeamChoices();
  if (setup.teams === 'unknown') {
    return null;
  }
  if (setup.teams === 'none') {
    return <S.Quiet>{C.NO_TEAMS}</S.Quiet>;
  }
  return (
    <RemoteSearchSelect
      label={C.TEAM_LABEL}
      placeholder={C.TEAM_NONE}
      searchLabel={C.TEAM_SEARCH}
      value={form.team?.id ?? null}
      valueLabel={form.team?.name}
      loadPage={loadTeams}
      errorText={() => C.TEAM_FAILED}
      error={form.state.errors.unitId}
      onChange={(id, option) => form.setTeam(id === NO_TEAM ? null : { id, name: option.label })}
    />
  );
}

/** What went wrong that is not about one field. It comes after the fields, so it is brought into view. */
function Problem({ text }: { text: string }): JSX.Element {
  const said = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // Not returned: some browsers answer a scroll with a promise, which is no clean-up.
    said.current?.scrollIntoView({ block: 'nearest' });
  }, [text]);
  return (
    <S.Said ref={said}>
      <Notice tone="warning" role="alert">
        {text}
      </Notice>
    </S.Said>
  );
}

export interface InviteFieldsProps extends FieldProps {
  setup: InviteSetup;
  field: RefObject<HTMLTextAreaElement | null>;
}

/** Who to invite, as what, and into which team; then any problem that is not about one field. */
export function InviteFields({ form, setup, field }: InviteFieldsProps): JSX.Element {
  return (
    <>
      {setup.mailReady ? null : <Notice tone="info">{C.NO_MAIL}</Notice>}
      <EmailsField form={form} field={field} />
      <RoleField form={form} setup={setup} />
      <TeamField form={form} setup={setup} />
      {form.state.problem ? <Problem text={form.state.problem} /> : null}
    </>
  );
}
