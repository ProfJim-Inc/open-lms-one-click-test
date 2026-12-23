'use client';

import { MakerIcon, type MakerIconName } from '@open-lms/maker-ui';
import type { JSX, ReactNode, Ref } from 'react';
import { StateMain, StateProduct, StateRoot, StateTile } from '../../admin/_ui/StateCard.styles';
import { CardAction, Lead, SplitRoot, Title, Top } from './styles';

export interface InviteCardProps {
  icon: MakerIconName;
  /** Whose page this is: the organisation once the link is known, the product before that. */
  from: string;
  title: string;
  /** For a card that takes another's place: the focus goes to its heading, which is then read. */
  titleRef?: Ref<HTMLHeadingElement>;
  children: ReactNode;
  /** Fields, which fill the card's width under its text. */
  form?: ReactNode;
  actions?: ReactNode;
}

/** Every state of the page behind an invite link is drawn in this one card. */
export function InviteCard(props: InviteCardProps): JSX.Element {
  const { icon, from, title, titleRef, children, form, actions } = props;
  const Root = form ? SplitRoot : StateRoot;
  return (
    <StateMain>
      <Root>
        <Top>
          <StateTile aria-hidden="true">
            <MakerIcon name={icon} size={24} />
          </StateTile>
          <StateProduct>{from}</StateProduct>
        </Top>
        <Title ref={titleRef} tabIndex={-1}>
          {title}
        </Title>
        <Lead>{children}</Lead>
        {form}
        {actions ? <CardAction>{actions}</CardAction> : null}
      </Root>
    </StateMain>
  );
}
