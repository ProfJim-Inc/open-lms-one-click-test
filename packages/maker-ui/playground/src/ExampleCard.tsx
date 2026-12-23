import Typography from '@mui/material/Typography';
import { Component } from 'react';
import type { JSX, ReactNode } from 'react';
import type { MakerExample } from '../../src/examples';
import { Card, Stage } from './playground.styles';

class Boundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };

  static getDerivedStateFromError(error: Error): { error: Error } {
    return { error };
  }

  render(): ReactNode {
    return this.state.error ? (
      <Typography variant="body" color="error">
        {this.state.error.message}
      </Typography>
    ) : (
      this.props.children
    );
  }
}

/** One live example in a titled card; render errors stay inside the card. */
export function ExampleCard({ example }: { example: MakerExample }): JSX.Element {
  const Render = example.render;
  return (
    <Card>
      <Typography variant="eyebrow" component="h3">
        {example.title}
      </Typography>
      <Stage>
        <Boundary>
          <Render />
        </Boundary>
      </Stage>
    </Card>
  );
}
