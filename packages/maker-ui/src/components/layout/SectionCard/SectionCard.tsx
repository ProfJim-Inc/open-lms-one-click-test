import { useId } from 'react';
import type { JSX } from 'react';
import { hasNode } from '../../internal';
import {
  CardActions,
  CardBody,
  CardDescription,
  CardHead,
  CardHeadText,
  CardRoot,
  CardTitle,
} from './SectionCard.styles';
import type { SectionCardProps } from './SectionCard.types';

/** Titled card section for settings, theme and billing pages; `tone="danger"` for a danger zone. */
export function SectionCard(props: SectionCardProps): JSX.Element {
  const { title, description, actions, children, ...root } = props;
  const { tone = 'default', headingLevel = 2, ...section } = root;
  const headingId = `${useId()}-title`;
  return (
    <CardRoot component="section" {...section} aria-labelledby={headingId} data-tone={tone}>
      <CardHead>
        <CardHeadText>
          <CardTitle as={`h${headingLevel}`} id={headingId}>
            {title}
          </CardTitle>
          {hasNode(description) ? <CardDescription>{description}</CardDescription> : null}
        </CardHeadText>
        {hasNode(actions) ? <CardActions>{actions}</CardActions> : null}
      </CardHead>
      {hasNode(children) ? <CardBody>{children}</CardBody> : null}
    </CardRoot>
  );
}
