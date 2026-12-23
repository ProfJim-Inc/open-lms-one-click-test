import type { JSX } from 'react';

/** Design-system section a component's examples appear under. */
export type MakerExampleGroup =
  | 'Foundations'
  | 'Motion'
  | 'Actions'
  | 'Inputs'
  | 'Selects'
  | 'Pickers'
  | 'Overlays'
  | 'Navigation'
  | 'Data'
  | 'Layout'
  | 'Shell';

/** One live example on the design-system page: a named state of a component. */
export interface MakerExample {
  title: string;
  render: () => JSX.Element;
}

/** All examples of one component, rendered together on the design-system page. */
export interface MakerExampleSet {
  group: MakerExampleGroup;
  component: string;
  examples: readonly MakerExample[];
}
