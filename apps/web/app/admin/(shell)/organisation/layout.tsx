import type { ReactNode } from 'react';
import { loadMe } from '../../../_api/me';
import { decidePage } from '../../_guard/decide';
import { entryByKey } from '../../_menu/menu';
import { OrgScreen } from './_tree/OrgScreen';
import { loadTop } from './_unit/load';

/**
 * The tree is a layout so that choosing a unit, which only changes the address, never loads or
 * closes it. It makes the page's own check first; the page says why when it does not pass.
 */
export default async function OrganisationLayout({ children }: { children: ReactNode }) {
  const entry = entryByKey('organisation');
  const decision = decidePage(await loadMe(), entry);
  if (decision.kind !== 'allow') {
    return children;
  }
  const canManage = decision.me.permissions.includes('org.manage');
  return (
    <OrgScreen title={entry.label} first={await loadTop()} canManage={canManage}>
      {children}
    </OrgScreen>
  );
}
