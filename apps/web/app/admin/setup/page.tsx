import type { ApiFailure } from '../../_api/admin-call';
import { loadMe } from '../../_api/me';
import { fetchSetup } from '../../_api/setup';
import { entryBrand, stateScreen } from '../_entry/state-screen';
import { decideShell } from '../_guard/decide';
import { ADMIN_TITLE } from '../_ui/brand';
import { STATE_COPY } from '../_ui/state-copy';
import { PageRefused } from '../_ui/pages';
import { StateMain } from '../_ui/StateCard.styles';
import { SetupWizard } from './SetupWizard';
import { COPY } from './copy';

function noAccess() {
  return (
    <StateMain>
      <PageRefused label={COPY.title} />
    </StateMain>
  );
}

function readProblem(problem: ApiFailure) {
  switch (problem.kind) {
    case 'forbidden':
      return noAccess();
    case 'account':
      return stateScreen({ kind: problem.state, requestId: null });
    case 'signed_out':
      return stateScreen({ kind: 'signed_out', requestId: null });
    case 'unavailable':
      return stateScreen({
        kind: problem.reason === 'auth' ? 'auth_unavailable' : 'unreachable',
        requestId: null,
      });
    default:
      return stateScreen({
        kind: 'error',
        requestId: 'requestId' in problem ? problem.requestId : null,
      });
  }
}

// Setup stands outside the shell and has no menu entry.
export async function generateMetadata() {
  const decision = decideShell(await loadMe());
  if (decision.kind === 'state') {
    return { title: `${STATE_COPY[decision.state.kind].title} · ${ADMIN_TITLE}` };
  }
  const label = decision.me.permissions.includes('platform.manage') ? COPY.title : COPY.noAccess;
  return { title: `${label} · ${ADMIN_TITLE}` };
}

export default async function Setup() {
  const decision = decideShell(await loadMe());
  if (decision.kind === 'state') {
    return stateScreen(decision.state);
  }
  const { organisationId, permissions } = decision.me;
  if (!permissions.includes('platform.manage')) {
    return noAccess();
  }
  const result = await fetchSetup();
  if (!result.ok) {
    return readProblem(result);
  }
  return (
    <SetupWizard
      key={organisationId}
      organisationId={organisationId}
      permissions={permissions}
      initial={result.data}
      brand={entryBrand()}
    />
  );
}
