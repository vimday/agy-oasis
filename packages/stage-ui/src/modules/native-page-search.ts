import { STUDIO_DESTINATIONS, type StudioSectionId } from '@agy-oasis/studio-ui/embedded';

export type NativeSectionId = StudioSectionId | 'overview' | 'dashboard' | 'sensory' | 'power';

export interface NativeKeywordEntry {
  readonly section: NativeSectionId;
  readonly labelKey: string;
  readonly keywords: readonly string[];
}

export interface NativeKeywordHit {
  readonly section: NativeSectionId;
  readonly label: string;
  readonly matched: string;
}

/** Export the legacy catalog shape while resolving all hits to the current Studio page. */
export const NATIVE_SECTION_KEYWORDS: readonly NativeKeywordEntry[] = Object.freeze(
  STUDIO_DESTINATIONS.map(({ id, labelKey, keywords }) => ({
    section: id, labelKey, keywords: keywords.split(/\s+/),
  })),
);

export function searchNativePageKeywords(
  query: string,
  t: (key: string) => string,
): NativeKeywordHit[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const words = q.split(/\s+/);
  const hits: NativeKeywordHit[] = [];
  for (const { id, labelKey, keywords, terms } of STUDIO_DESTINATIONS) {
    const label = t(labelKey);
    const haystack = [id, label, ...keywords.split(/\s+/), ...terms.map((key) => t(key))];
    const matched = words.map((word) => haystack.find((text) => text.toLowerCase().includes(word)));
    if (matched.every(Boolean)) hits.push({ section: id, label, matched: matched.join(' ') });
  }
  return hits;
}
