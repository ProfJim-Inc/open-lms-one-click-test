import { currentTheme } from '../../../(learner)/_themes';
import { readBrandToEdit, viewOf } from '../../../_api/brand';
import { adminPage, adminTitle } from '../../_guard/admin-page';
import { problemOf } from '../../_list/problem';
import { BrandProblem } from './_screen/BrandProblem';
import { BrandScreen } from './_screen/BrandScreen';

export const generateMetadata = adminTitle('brand');

export default adminPage('brand', async ({ entry }) => {
  const brand = await readBrandToEdit();
  // Never the standard look here: publishing from it would overwrite the saved one.
  return brand.ok ? (
    <BrandScreen current={viewOf(brand.data)} standard={currentTheme().picture} />
  ) : (
    <BrandProblem path={entry.path} problem={problemOf(brand)} />
  );
});
