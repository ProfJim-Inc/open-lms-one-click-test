import type { JSX } from 'react';
import { hasNode } from '../../internal';
import {
  Actions,
  Description,
  HeadRow,
  HeadText,
  HeaderRoot,
  Slot,
  Title,
} from './PageHeader.styles';
import type { PageHeaderProps } from './PageHeader.types';

/** Top of a page: breadcrumbs, heading, one-line description, actions and tabs. */
export function PageHeader(props: PageHeaderProps): JSX.Element {
  const { title, description, breadcrumbs, actions, tabs, headingLevel = 1, ...root } = props;
  return (
    <HeaderRoot {...root}>
      {hasNode(breadcrumbs) ? <Slot>{breadcrumbs}</Slot> : null}
      <HeadRow>
        <HeadText>
          <Title as={`h${headingLevel}`} data-page-title="">
            {title}
          </Title>
          {hasNode(description) ? <Description>{description}</Description> : null}
        </HeadText>
        {hasNode(actions) ? <Actions>{actions}</Actions> : null}
      </HeadRow>
      {hasNode(tabs) ? <Slot>{tabs}</Slot> : null}
    </HeaderRoot>
  );
}
