import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import CardActionArea from '@mui/material/CardActionArea';
import CardMedia from '@mui/material/CardMedia';
import type { JSX, ReactNode } from 'react';
import { hasNode } from '../../internal';
import {
  CARD,
  CardBar,
  CardFoot,
  CardLabel,
  CardMeta,
  CardName,
  CardRow,
  FILL_CARD,
  PICTURE,
  ProgressTrack,
} from './MediaCard.styles';
import type { MediaCardProps } from './MediaCard.types';

const percent = (value: number): string => `${Math.min(1, Math.max(0, value)) * 100}%`;

type ActionProps = Pick<MediaCardProps, 'href' | 'onClick' | 'linkComponent'> & {
  children: ReactNode;
};

/** The card's content as a link with `href`, a button with `onClick`, else as it is. */
function CardAction({ href, onClick, linkComponent, children }: ActionProps): JSX.Element {
  if (href !== undefined) {
    return (
      <CardActionArea sx={FILL_CARD} component={linkComponent ?? 'a'} href={href} onClick={onClick}>
        {children}
      </CardActionArea>
    );
  }
  return onClick ? (
    <CardActionArea sx={FILL_CARD} onClick={onClick}>
      {children}
    </CardActionArea>
  ) : (
    <Box sx={FILL_CARD}>{children}</Box>
  );
}

function Bar({ progress }: { progress: number | null }): JSX.Element {
  return (
    <CardBar>
      <ProgressTrack aria-hidden="true" data-empty={progress === null || undefined}>
        {progress === null ? null : <i style={{ width: percent(progress) }} />}
      </ProgressTrack>
    </CardBar>
  );
}

type DetailsProps = Pick<MediaCardProps, 'label' | 'meta' | 'note' | 'progress'>;

/** The label and the meta line across from each other; nothing when there is neither. */
function LabelRow({ label, meta }: Pick<DetailsProps, 'label' | 'meta'>): JSX.Element | null {
  const both = hasNode(label) && hasNode(meta);
  if (!hasNode(label) && !hasNode(meta)) {
    return null;
  }
  return (
    <CardRow>
      {hasNode(label) ? <CardLabel>{label}</CardLabel> : null}
      {both ? ' ' : null}
      {hasNode(meta) ? <CardMeta>{meta}</CardMeta> : null}
    </CardRow>
  );
}

/** What the card says of the thing, at the foot of the card under a hairline. */
function Details({ label, meta, note, progress }: DetailsProps): JSX.Element | null {
  if (!hasNode(label) && !hasNode(meta) && !hasNode(note) && progress === undefined) {
    return null;
  }
  return (
    <CardFoot>
      <LabelRow label={label} meta={meta} />
      {hasNode(note) ? <CardMeta>{note}</CardMeta> : null}
      {progress === undefined ? null : <Bar progress={progress} />}
    </CardFoot>
  );
}

/** Maker card with a picture, a title, a meta line and a progress bar; a link or a button. */
export function MediaCard(props: MediaCardProps): JSX.Element {
  const { image, title, label, meta, note, progress, href, onClick, linkComponent, ...card } =
    props;
  return (
    <Card sx={CARD} {...card}>
      <CardAction href={href} onClick={onClick} linkComponent={linkComponent}>
        <CardMedia component="img" image={image} alt="" sx={PICTURE} />
        <CardName>{title}</CardName>
        <Details label={label} meta={meta} note={note} progress={progress} />
      </CardAction>
    </Card>
  );
}
