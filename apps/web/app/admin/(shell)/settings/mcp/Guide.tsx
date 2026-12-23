'use client';

import {
  BookIcon,
  Button,
  Dialog,
  IconTile,
  InlineCode,
  Notice,
  PanelCard,
  PersonIcon,
  ShieldIcon,
  SlidersIcon,
} from '@open-lms/maker-ui';
import { useId, useState, type JSX } from 'react';
import { ASSISTANT_CLIENTS } from '../../../../_mcp/assistants.data';
import { LIMITS, PARTS, SUMMARY, TITLE, type GuideStep } from './guide.data';
import * as S from './Guide.styles';

const ICONS = { admin: <SlidersIcon />, learner: <PersonIcon /> };

const ClientIds = (): JSX.Element => (
  <S.Clients>
    {Object.values(ASSISTANT_CLIENTS).map(({ name, clientId }) => (
      <div key={clientId}>
        <dt>{name}</dt>
        <dd>
          <InlineCode size="md">{clientId}</InlineCode>
        </dd>
      </div>
    ))}
  </S.Clients>
);

const Step = ({ title, detail, clientIds }: GuideStep): JSX.Element => (
  <S.Step>
    <div>
      <strong>{title}</strong>
      <S.Detail>{detail}</S.Detail>
      {clientIds ? <ClientIds /> : null}
    </div>
  </S.Step>
);

function Part({ icon, title, steps }: Omit<(typeof PARTS)[number], 'key'> & { icon: JSX.Element }) {
  const id = useId();
  return (
    <PanelCard outerSx={{ padding: 0 }}>
      <S.Part aria-labelledby={id}>
        <S.Heading>
          <IconTile aria-hidden="true">{icon}</IconTile>
          <h3 id={id}>{title}</h3>
        </S.Heading>
        <S.Steps>
          {steps.map((step) => (
            <Step key={step.title} {...step} />
          ))}
        </S.Steps>
      </S.Part>
    </PanelCard>
  );
}

/** What an admin sets up, and what a learner then goes through to connect an assistant. */
export function Guide(): JSX.Element {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="secondary" startIcon={<BookIcon />} onClick={() => setOpen(true)}>
        Guide
      </Button>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title={TITLE}
        description={SUMMARY}
        size="lg"
      >
        <S.Body>
          <S.Parts>
            {PARTS.map(({ key, ...part }) => (
              <Part key={key} icon={ICONS[key]} {...part} />
            ))}
          </S.Parts>
          <Notice tone="info" icon={<ShieldIcon />}>
            {LIMITS}
          </Notice>
        </S.Body>
      </Dialog>
    </>
  );
}
