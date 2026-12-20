import type { TranslatorFn } from '../App.js';
import type { PowerSectionId, StudioSnapshot } from '../types.js';
import { AtelierPacksCard } from './AtelierPacksCard.js';
import { AtelierRulesCard } from './AtelierRulesCard.js';
import { GeneralSettings } from './GeneralSettings.js';
import { PowerAccountsProxySection } from './PowerAccountsProxySection.js';
import { PowerAiCard } from './PowerAiCard.js';
import { PowerHealthSection } from './PowerHealthSection.js';
import { PowerPreviewSection } from './PowerPreviewSection.js';
import { PowerSyncCard } from './PowerSyncCard.js';

interface Props {
  snapshot: StudioSnapshot;
  onLocalPatch: (patch: Partial<StudioSnapshot>) => void;
  onStatus: (msg: string) => void;
  section: PowerSectionId;
  t: TranslatorFn;
}

export function PowerSettingsTab(props: Props) {
  switch (props.section) {
    case 'general': return <GeneralSettings {...props} />;
    case 'accounts':
    case 'proxy': return <PowerAccountsProxySection {...props} showAccounts={props.section === 'accounts'} showProxy={props.section === 'proxy'} />;
    case 'sync': return <PowerSyncCard {...props} />;
    case 'ai': return <PowerAiCard {...props} />;
    case 'preview': return <PowerPreviewSection {...props} />;
    case 'packs': return <AtelierPacksCard {...props} />;
    case 'rules': return <AtelierRulesCard {...props} />;
    case 'health': return <PowerHealthSection {...props} />;
  }
}
