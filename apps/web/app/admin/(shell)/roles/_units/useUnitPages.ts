import type { RemotePage, RemotePageRequest, SelectOption } from '@open-lms/maker-ui';
import { useCursorPages } from '../../people/_pick/useCursorPages';
import { findUnitsAction } from '../_actions/actions';
import type { UnitPick } from '../_actions/find-units';

const optionOf = ({ id, name, path }: UnitPick): SelectOption => ({
  value: id,
  label: name,
  description: path === '' ? undefined : path,
});

/** Divisions and teams to pick from, page by page. */
export const useUnitPages = (): ((request: RemotePageRequest) => Promise<RemotePage>) =>
  useCursorPages(findUnitsAction, optionOf);
