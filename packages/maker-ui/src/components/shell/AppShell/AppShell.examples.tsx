import { styled } from '@mui/material/styles';
import type { JSX } from 'react';
import type { MakerExampleSet } from '../../../examples/types';
import { Button } from '../../actions';
import { SearchField } from '../../inputs';
import { ShellAccount } from '../ShellAccount/ShellAccount';
import { AccountMenu } from './accountMenuExample';
import { AppShell } from './AppShell';
import type { ShellNavGroup, ShellNavMode } from './AppShell.types';
import { EXAMPLE_NAV, EXAMPLE_SECTION_NAV, ExampleLockup } from './appShellExampleData';

const FRAME_HEIGHT = 560;

// A scrolling window so the example sits in a card instead of taking the page.
const Frame = styled('div')(({ theme }) => ({
  width: '100%',
  height: FRAME_HEIGHT,
  overflow: 'auto',
  border: `1px solid ${theme.maker.border.default}`,
  borderRadius: theme.maker.corner.container,
  background: theme.maker.surface.page,
  '&[data-phone="true"]': { maxWidth: 375 },
}));

const Filler = styled('p')(({ theme }) => ({
  ...theme.typography.bodySm,
  margin: `0 0 ${theme.maker.space.md}px`,
  color: theme.maker.text.secondary,
}));

interface DemoProps {
  mode: ShellNavMode;
  mainId: string;
  /** Account slot as a Menu trigger instead of the plain ShellAccount. */
  menu?: boolean;
  nav?: readonly ShellNavGroup[];
}

function Demo({ mode, mainId, menu = false, nav = EXAMPLE_NAV }: DemoProps): JSX.Element {
  return (
    <Frame data-phone={mode === 'phone'}>
      <AppShell
        nav={nav}
        activeKey="sessions"
        navMode={mode}
        mainId={mainId}
        height={`${FRAME_HEIGHT - 2}px`}
        brand={<ExampleLockup />}
        title="Riverside Learning"
        search={<SearchField aria-label="Search learners" placeholder="Search learners" />}
        actions={<Button size="sm">Invite</Button>}
        account={menu ? <AccountMenu /> : <ShellAccount name="Sam Adeyemi" role="Admin" />}
      >
        {Array.from({ length: 12 }, (_, index) => (
          <Filler key={index}>Page content row {index + 1}.</Filler>
        ))}
      </AppShell>
    </Frame>
  );
}

export const appShellExamples: MakerExampleSet = {
  group: 'Shell',
  component: 'AppShell',
  examples: [
    {
      title: 'Auto (follows the viewport)',
      render: () => <Demo mode="auto" mainId="shell-auto" />,
    },
    { title: 'Full sidebar (desktop)', render: () => <Demo mode="full" mainId="shell-full" /> },
    { title: 'Icon rail (laptop)', render: () => <Demo mode="rail" mainId="shell-rail" /> },
    { title: 'Phone bar and drawer', render: () => <Demo mode="phone" mainId="shell-phone" /> },
    {
      title: 'Account menu in the account slot',
      render: () => <Demo mode="full" mainId="shell-account" menu />,
    },
    {
      title: 'Section flyout beside the rail',
      render: () => <Demo mode="rail" mainId="shell-section-rail" nav={EXAMPLE_SECTION_NAV} />,
    },
    {
      title: 'Section listed in the full sidebar',
      render: () => <Demo mode="full" mainId="shell-section-full" nav={EXAMPLE_SECTION_NAV} />,
    },
  ],
};
