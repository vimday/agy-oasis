import { EN_HOST_MESSAGES, EN_OASIS_MESSAGES } from './keys.js';
import type { HostMessageKey, OasisMessageKey } from './keys.js';

export const EN_OASIS: Readonly<Record<OasisMessageKey, string>> = EN_OASIS_MESSAGES;
export const EN_HOST: Readonly<Record<HostMessageKey, string>> = EN_HOST_MESSAGES;
