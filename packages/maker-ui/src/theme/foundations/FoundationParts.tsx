import { styled } from '@mui/material/styles';
import Typography from '@mui/material/Typography';
import type { CSSProperties, JSX } from 'react';
import { makerTokens } from '../tokens';
import type { MakerTypeRole } from '../tokens';

type ColourGroup = Readonly<Record<string, string | Readonly<Record<string, string>>>>;

const Grid = styled('div')(({ theme }) => ({
  display: 'grid',
  gap: theme.spacing(3),
  gridTemplateColumns: 'repeat(auto-fill, minmax(120px, 1fr))',
  width: '100%',
}));

const Chip = styled('div')(({ theme }) => ({
  display: 'grid',
  gap: theme.spacing(1),
  minWidth: 0,
  '& > span:first-of-type': {
    height: 48,
    borderRadius: theme.maker.corner.default,
    border: `${theme.maker.borderWidth.default}px solid ${theme.maker.border.default}`,
  },
}));

const Name = styled('span')(({ theme }) => ({
  ...theme.typography.caption,
  color: theme.maker.text.secondary,
  overflowWrap: 'anywhere',
}));

/** Flattens `{ info: { fg, bg } }` into `[['info.fg', value], …]`. */
export function flattenColours(group: ColourGroup, prefix = ''): Array<[string, string]> {
  return Object.entries(group).flatMap(([key, value]) =>
    typeof value === 'string'
      ? [[`${prefix}${key}`, value]]
      : flattenColours(value, `${prefix}${key}.`),
  );
}

/** Colour swatches for one token group, labelled with the token name and value. */
export function Swatches({ group }: { group: ColourGroup }): JSX.Element {
  return (
    <Grid>
      {flattenColours(group).map(([name, value]) => (
        <Chip key={name}>
          <span style={{ background: value }} />
          <Name>{name}</Name>
          <Name>{value}</Name>
        </Chip>
      ))}
    </Grid>
  );
}

const ROLES = Object.keys(makerTokens.typography) as MakerTypeRole[];

/** Every Maker type role at its real size. */
export function TypeScale(): JSX.Element {
  return (
    <div style={{ display: 'grid', gap: 12 }}>
      {ROLES.map((role) => {
        const spec = makerTokens.typography[role];
        return (
          <div key={role}>
            <Name>{`${role} · ${spec.fontSize}px / ${spec.fontWeight}`}</Name>
            <Typography variant={role} component="p">
              The coach listens, then answers.
            </Typography>
          </div>
        );
      })}
    </div>
  );
}

const Bar = styled('span')(({ theme }) => ({
  display: 'block',
  height: 16,
  background: theme.maker.surface.action,
  borderRadius: theme.maker.corner.checkbox,
}));

/** The Maker spacing scale as bars of the real width. */
export function SpacingScale(): JSX.Element {
  return (
    <div style={{ display: 'grid', gap: 8 }}>
      {Object.entries(makerTokens.space).map(([name, px]) => (
        <div key={name} style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <Name style={{ width: 72 }}>{`${name} ${px}`}</Name>
          <Bar style={{ width: px }} />
        </div>
      ))}
    </div>
  );
}

const Tile = styled('div')(({ theme }) => ({
  display: 'grid',
  placeItems: 'center',
  height: 72,
  background: theme.maker.surface.card,
  border: `${theme.maker.borderWidth.default}px solid ${theme.maker.border.default}`,
}));

/** One tile per token entry, styled by `style(value)`. */
export function TokenTiles({
  entries,
  style,
}: {
  entries: ReadonlyArray<[string, string | number]>;
  style: (value: string | number) => CSSProperties;
}): JSX.Element {
  return (
    <Grid>
      {entries.map(([name, value]) => (
        <Chip key={name}>
          <Tile style={style(value)}>
            <Name>{name}</Name>
          </Tile>
        </Chip>
      ))}
    </Grid>
  );
}
