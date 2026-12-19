import { convertRecordToZhTw } from '../zh-tw.js';
import type { HostMessageKey, OasisMessageKey } from './keys.js';
import { ZH_CN_HOST, ZH_CN_OASIS } from './zh-CN.js';

export const ZH_TW_OASIS: Readonly<Record<OasisMessageKey, string>> = convertRecordToZhTw(
  ZH_CN_OASIS,
  {
    'oasis.brand': '綠洲',
    'oasis.theme.obsidian': '曜石暗夜',
    'oasis.theme.vesper': '暮藍夜曲'
  }
);

export const ZH_TW_HOST: Readonly<Record<HostMessageKey, string>> = convertRecordToZhTw(
  ZH_CN_HOST,
  {
    'Reveal in Finder': '在 Finder 中顯示',
    'Show in File Explorer': '在檔案總管中顯示'
  }
);
