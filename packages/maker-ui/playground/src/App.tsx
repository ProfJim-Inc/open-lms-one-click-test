import Typography from '@mui/material/Typography';
import { useMemo, useState } from 'react';
import type { JSX } from 'react';
import { ExamplePreviewProvider } from '../../src/examples';
import type { MakerExampleSet } from '../../src/examples';
import { MotionPreference } from '../../src/motion';
import { MakerProvider } from '../../src/theme';
import { collectSets, groupSets } from './collect';
import { ExampleCard } from './ExampleCard';
import {
  CardGrid,
  Layout,
  Main,
  NavButton,
  Section,
  Side,
  Toggle,
  Toolbar,
} from './playground.styles';
import { useHashGroup } from './useHashGroup';

const GROUPS = groupSets(collectSets());
const GROUP_NAMES = GROUPS.map(([g]) => g);

function SetSection({ set }: { set: MakerExampleSet }): JSX.Element {
  return (
    <Section aria-labelledby={`set-${set.component}`}>
      <Typography variant="sectionTitle" component="h2" id={`set-${set.component}`}>
        {set.component}
      </Typography>
      <CardGrid>
        {set.examples.map((example) => (
          <ExampleCard key={example.title} example={example} />
        ))}
      </CardGrid>
    </Section>
  );
}

interface SwitchProps {
  label: string;
  on: boolean;
  onToggle: () => void;
}

function Switch({ label, on, onToggle }: SwitchProps): JSX.Element {
  return (
    <Toggle type="button" aria-pressed={on} onClick={onToggle}>
      {`${label}: ${on ? 'on' : 'off'}`}
    </Toggle>
  );
}

export function App(): JSX.Element {
  const [group, go] = useHashGroup(GROUP_NAMES);
  const [reduced, setReduced] = useState(false);
  const [loading, setLoading] = useState(false);
  const preview = useMemo(() => ({ loading }), [loading]);
  const sets = GROUPS.find(([g]) => g === group)?.[1] ?? [];
  return (
    <MakerProvider>
      <MotionPreference reducedMotion={reduced}>
        <ExamplePreviewProvider value={preview}>
          <Layout>
            <Side aria-label="Sections">
              <Typography variant="cardTitle" component="p">
                Maker UI
              </Typography>
              {GROUPS.map(([g, list]) => (
                <NavButton
                  key={g}
                  type="button"
                  aria-current={g === group ? 'page' : undefined}
                  onClick={() => go(g)}
                >
                  {`${g} (${list.length})`}
                </NavButton>
              ))}
            </Side>
            <Main>
              <Typography variant="pageTitle" component="h1">
                {group}
              </Typography>
              <Toolbar>
                <Switch label="Reduced motion" on={reduced} onToggle={() => setReduced(!reduced)} />
                <Switch
                  label="Simulate loading"
                  on={loading}
                  onToggle={() => setLoading(!loading)}
                />
              </Toolbar>
              {sets.map((set) => (
                <SetSection key={set.component} set={set} />
              ))}
            </Main>
          </Layout>
        </ExamplePreviewProvider>
      </MotionPreference>
    </MakerProvider>
  );
}
