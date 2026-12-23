'use client';

import Popover from '@mui/material/Popover';
import { Button, ColorPicker, SectionCard } from '@open-lms/maker-ui';
import { useId, useState, type JSX } from 'react';
import { sameLook, STANDARD_LOOK } from '../../../../_brand/palette';
import { COPY } from './copy';
import { ChooseButton, useDrop } from './PictureButtons';
import * as S from './styles';
import type { BrandDraft } from './use-brand';

const SUGGESTED = ['#10515A', '#D9A73E', '#1F2A37', '#2557D6', '#7A1F2B', '#C2410C'];

function LogoField({ brand }: { brand: BrandDraft }): JSX.Element {
  const { logo } = brand.pictures;
  const take = (file: File) => brand.pick('logo', file);
  const drop = useDrop(take);
  return (
    <S.Field>
      <S.Label>{COPY.logo}</S.Label>
      <S.Drop {...drop}>
        {logo === null ? null : (
          <S.LogoPlate>
            <img src={logo} alt={COPY.logoAlt} />
          </S.LogoPlate>
        )}
        <S.Row>
          <ChooseButton label={COPY.chooseLogo} onFile={take} />
          {logo === null ? null : (
            <Button variant="tertiary" size="sm" onClick={() => brand.remove('logo')}>
              {COPY.removeLogo}
            </Button>
          )}
        </S.Row>
        <S.Small>{COPY.logoHint}</S.Small>
      </S.Drop>
    </S.Field>
  );
}

interface ColorFieldProps {
  label: string;
  value: string;
  onChange: (color: string) => void;
}

function ColorField({ label, value, onChange }: ColorFieldProps): JSX.Element {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const id = useId();
  const close = () => setAnchor(null);
  return (
    <S.Field>
      <S.Label id={id}>{label}</S.Label>
      <S.Swatch
        type="button"
        aria-haspopup="dialog"
        aria-expanded={anchor !== null}
        aria-label={`${label}, ${value}`}
        onClick={({ currentTarget }) => setAnchor(currentTarget)}
      >
        <i aria-hidden="true" style={{ background: value }} />
        {value}
      </S.Swatch>
      <Popover
        open={anchor !== null}
        anchorEl={anchor}
        onClose={close}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'left' }}
        slotProps={{
          paper: { role: 'dialog', 'aria-labelledby': id, sx: { mt: 1, p: 2, borderRadius: 3 } },
        }}
      >
        <ColorPicker
          label={label}
          value={value}
          onChange={onChange}
          onConfirm={close}
          palette={SUGGESTED}
        />
      </Popover>
    </S.Field>
  );
}

function Colors({ brand }: { brand: BrandDraft }): JSX.Element {
  const { look, setLook } = brand;
  return (
    <S.Field>
      <S.Pair>
        <ColorField
          label={COPY.mainColor}
          value={look.mainColor}
          onChange={(mainColor) => setLook({ mainColor })}
        />
        <ColorField
          label={COPY.accentColor}
          value={look.accentColor}
          onChange={(accentColor) => setLook({ accentColor })}
        />
      </S.Pair>
      {sameLook(look, STANDARD_LOOK) ? null : (
        <S.Row>
          <Button variant="tertiary" size="sm" onClick={() => setLook(STANDARD_LOOK)}>
            {COPY.standardColors}
          </Button>
        </S.Row>
      )}
    </S.Field>
  );
}

function BackgroundField({ brand, standard }: BrandFieldsProps): JSX.Element {
  const { background } = brand.pictures;
  const take = (file: File) => brand.pick('background', file);
  const drop = useDrop(take);
  return (
    <S.Field>
      <S.Label>{COPY.background}</S.Label>
      <S.Drop {...drop}>
        <S.Picture src={background ?? standard ?? undefined} alt={COPY.backgroundAlt} />
        <S.Row>
          <ChooseButton label={COPY.chooseBackground} onFile={take} />
          {background === null ? null : (
            <Button variant="tertiary" size="sm" onClick={() => brand.remove('background')}>
              {COPY.standardBackground}
            </Button>
          )}
        </S.Row>
        <S.Small>{COPY.backgroundHint}</S.Small>
      </S.Drop>
    </S.Field>
  );
}

export interface BrandFieldsProps {
  brand: BrandDraft;
  /** The learner theme's own picture. */
  standard: string | null;
}

export function BrandFields({ brand, standard }: BrandFieldsProps): JSX.Element {
  return (
    <SectionCard title={COPY.brand}>
      <S.Columns>
        <S.Fields>
          <Colors brand={brand} />
          <LogoField brand={brand} />
        </S.Fields>
        <BackgroundField brand={brand} standard={standard} />
      </S.Columns>
    </SectionCard>
  );
}
