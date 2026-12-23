// @vitest-environment node
import { permissionsOf, ROLES, type Permission } from '@open-lms/contracts';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fetchMailStatus } from '../../../../../_api/invites';
import { fetchUnits } from '../../../../../_api/org-units';
import { loadInviteSetup } from '../setup';

vi.mock('server-only', () => ({}));
vi.mock('../../../../../_api/invites', () => ({ fetchMailStatus: vi.fn() }));
vi.mock('../../../../../_api/org-units', () => ({ fetchUnits: vi.fn() }));

const mail = vi.mocked(fetchMailStatus);
const units = vi.mocked(fetchUnits);
const UNIT = { id: '33333333-3333-4333-8333-000000000001' };
const viewer = (...permissions: Permission[]) => ({ id: 'me', permissions });
const FAILED = { ok: false, kind: 'unreadable' } as never;
const unitsAre = (items: unknown[]) =>
  units.mockResolvedValue({ ok: true, data: { items, nextCursor: null } } as never);
const mailIs = (configured: boolean) => mail.mockResolvedValue({ ok: true, data: { configured } });

beforeEach(() => {
  vi.resetAllMocks();
  unitsAre([UNIT]);
  mailIs(true);
});

describe('the roles an invite can carry', () => {
  it('is none for an admin who may not manage roles', async () => {
    expect((await loadInviteSetup(viewer('people.read', 'people.manage'))).roles).toEqual([]);
  });

  it('is every role for an admin who may do everything, narrowest first', async () => {
    const setup = await loadInviteSetup(viewer(...permissionsOf(ROLES)));
    expect(setup.roles).toEqual(['manager', 'author', 'admin', 'it_admin', 'auditor']);
  });

  it('leaves out a role that allows more than the admin may do', async () => {
    const setup = await loadInviteSetup(viewer(...permissionsOf(['admin'])));
    expect(setup.roles).toContain('admin');
    expect(setup.roles).not.toContain('it_admin');
  });
});

describe('the teams', () => {
  it('asks for one unit only, to know whether there is any', async () => {
    await loadInviteSetup(viewer('people.manage'));
    expect(units).toHaveBeenCalledWith({ limit: 1 });
  });

  it.each([
    ['some', [UNIT]],
    ['none', []],
  ])('says "%s"', async (teams, items) => {
    unitsAre(items);
    expect((await loadInviteSetup(viewer('people.manage'))).teams).toBe(teams);
  });

  it('says it does not know when they could not be read, so nothing false is shown', async () => {
    units.mockResolvedValue(FAILED);
    expect((await loadInviteSetup(viewer('people.manage'))).teams).toBe('unknown');
  });
});

describe('whether mail is set up', () => {
  it('is what the API says', async () => {
    mailIs(false);
    expect((await loadInviteSetup(viewer('people.manage'))).mailReady).toBe(false);
  });

  it('is taken as set up when it could not be read: no warning that may be false', async () => {
    mail.mockResolvedValue(FAILED);
    expect((await loadInviteSetup(viewer('people.manage'))).mailReady).toBe(true);
  });
});
