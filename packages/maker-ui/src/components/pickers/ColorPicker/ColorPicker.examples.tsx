import { useState } from 'react';
import type { FocusEvent, JSX } from 'react';
import type { MakerExampleSet } from '../../../examples/types';
import { makerTokens } from '../../../theme/tokens';
import { ColorPicker } from './ColorPicker';
import type { ColorPickerProps } from './ColorPicker.types';
import { pushRecent } from './colorModel';

const { teal, gold, ink, stone, paper, success, error, surface } = makerTokens;
const card = { maxWidth: 264 } as const;

// Maker scale colours stand in for a theme's palette.
const palette = [
  { value: teal['600'], label: 'Teal 600' },
  { value: teal['300'], label: 'Teal 300' },
  { value: gold['500'], label: 'Gold 500' },
  { value: success['500'], label: 'Success 500' },
  { value: error['700'], label: 'Error 700' },
  { value: ink['900'], label: 'Ink 900' },
  { value: stone['500'], label: 'Stone 500' },
  { value: paper.white, label: 'White' },
];

function Demo(props: Partial<ColorPickerProps>): JSX.Element {
  const [colour, setColour] = useState(props.defaultValue ?? teal['600']);
  const [recent, setRecent] = useState<string[]>(props.recent ? [...props.recent] : []);
  // Record a recent colour on commit (focus leaves the picker), not per change, so arrows never reorder the row.
  const onBlur = (event: FocusEvent<HTMLDivElement>): void => {
    if (props.recent && !event.currentTarget.contains(event.relatedTarget as Node | null)) {
      setRecent((list) => pushRecent(list, colour, 6));
    }
  };
  return (
    <div style={card} onBlur={onBlur}>
      <ColorPicker
        label="Primary accent"
        palette={palette}
        {...props}
        value={colour}
        recent={recent}
        onChange={setColour}
      />
    </div>
  );
}

export const colorPickerExamples: MakerExampleSet = {
  group: 'Pickers',
  component: 'ColorPicker',
  examples: [
    { title: 'Shade, hue and hex', render: () => <Demo /> },
    { title: 'No colour yet', render: () => <Demo defaultValue="" /> },
    {
      title: 'With recent colours',
      render: () => <Demo recent={[gold['700'], teal['800'], error['800']]} />,
    },
    {
      title: 'Contrast passes',
      render: () => (
        <Demo label="Primary text" contrastAgainst={surface.page} defaultValue={ink['900']} />
      ),
    },
    {
      title: 'Contrast fails',
      render: () => (
        <Demo label="Muted text" contrastAgainst={surface.page} defaultValue={stone['400']} />
      ),
    },
    {
      title: 'Large text (3:1)',
      render: () => (
        <Demo
          label="Heading"
          contrastAgainst={surface.page}
          contrastMinimum={3}
          defaultValue={stone['600']}
          hint="Checked at 3:1 for large text."
        />
      ),
    },
    { title: 'Disabled', render: () => <Demo disabled /> },
  ],
};
