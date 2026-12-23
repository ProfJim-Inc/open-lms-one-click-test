import { FinishConnection } from '../../_connections/FinishConnection';
import { learnerPage, learnerTitle } from '../../_guard/learner-page';
import { currentTheme } from '../../_themes';

interface Props {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

const text = (value: string | string[] | undefined): string =>
  typeof value === 'string' ? value : '';

export const generateMetadata = learnerTitle<Props>('Connecting your account');

/** Where a provider sends the browser after its sign-in. The page itself only reads the address. */
export default learnerPage<Props>(async (_context, { searchParams }) => {
  const { state, code, error } = await searchParams;
  const { Panel } = currentTheme();
  return (
    <Panel>
      <FinishConnection
        state={text(state)}
        code={text(code)}
        declined={text(error) === 'access_denied'}
      />
    </Panel>
  );
});
