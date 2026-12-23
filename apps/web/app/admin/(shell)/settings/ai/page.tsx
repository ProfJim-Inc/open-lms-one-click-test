import { adminPage, adminTitle } from '../../../_guard/admin-page';
import { loadAiProviders } from './_provider/load';
import { AiScreen } from './AiScreen';

export const generateMetadata = adminTitle('ai');

export default adminPage('ai', async () => <AiScreen provider={await loadAiProviders()} />);
