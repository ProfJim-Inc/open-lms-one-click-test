import { cleanup } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { anId } from '../../../../../../test/org-units';
import { namesBefore, pageOf } from '../../../../../../test/pages';
import { pickFromLaterPage } from '../../../../../../test/picker';
import { renderInTheme } from '../../../../../../test/render';
import { findUnitsAction } from '../../_actions/actions';
import { UnitPicker } from '../UnitPicker';

const router = { push: vi.fn() };
vi.mock('next/navigation', () => ({ useRouter: () => router }));
vi.mock('../../_actions/actions', () => ({ findUnitsAction: vi.fn() }));

afterEach(cleanup);

it('reaches a unit whose exact name sorts after more than 20 other matches', async () => {
  const units = [...namesBefore('Sales', 25), 'Sales'].map(
    (name) => ({ id: anId(), name, kind: 'team', path: '' }) as const,
  );
  vi.mocked(findUnitsAction).mockImplementation(async (_text, after) => ({
    kind: 'found',
    ...pageOf(units, after),
  }));
  renderInTheme(<UnitPicker state={{ role: 'it_admin', after: null, unit: null }} chosen={null} />);
  const picker = { button: /^Choose a unit/, search: 'Choose a unit', find: findUnitsAction };
  await pickFromLaterPage(picker, 'Sales');
  expect(router.push).toHaveBeenCalledWith(`/admin/roles?unit=${units.at(-1)?.id}`, {
    scroll: false,
  });
});
