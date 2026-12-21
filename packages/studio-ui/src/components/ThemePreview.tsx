import { memo } from 'preact/compat';
import type { ComponentChildren } from 'preact';
import type { GeneratedThemeTokens, ThemePresetPreviewSwatches } from '@agy-oasis/theme-engine';
import { OasisMark } from './Icons.js';

// All presets use the same silhouette so changes in contrast stay visible.
export const ThemeSwatch = memo(function ThemeSwatch({ colors, dark, selected }: {
  colors: ThemePresetPreviewSwatches; dark: boolean; selected?: GeneratedThemeTokens;
}) {
  const c = selected?.surfaces ?? colors;
  const primary = selected?.accent.primary ?? colors.primary;
  const ink = selected?.inks.foreground ?? colors.foreground;
  const night = selected ? selected.mode === 'dark' : dark;
  return (
    <svg class="oasis-palette-chip" viewBox="0 0 120 50" preserveAspectRatio="xMidYMid slice" aria-hidden="true"
      style={{ background: c.s0 }}>
      <circle cx="82" cy="19" r="19" fill={primary} opacity=".08" />
      <circle cx="82" cy="19" r="13" stroke={primary} stroke-width=".6" fill="none" opacity=".38" />
      <circle cx="82" cy="19" r="8" fill={primary} />
      {night && <g>
        <circle cx="86" cy="16" r="7" fill={c.s0} />
        <path d="M55 10h1m-19 6h1m63-4h1M68 6h1M30 7h.5m80 12h.5" stroke={ink} stroke-linecap="round" opacity=".72" />
      </g>}
      <path d="M0 32 33 16 56 28 69 24 92 34 120 17V50H0Z" fill={c.s4} />
      <path d="M0 19 24 26 35 21 64 34 88 36 120 23V50H0Z" fill={c.s2} />
      <path d="M0 26Q23 25 63 37L90 36 120 25V50H0Z" fill={primary} opacity=".44" />
      <path d="M0 35H120V50H0Z" fill={c.s1} />
      <path d="M64 36h32m-26 3h19m-13 3h11m-10 3h6m-24-3h5m24 4h4" stroke={primary} stroke-width=".9" stroke-linecap="round" />
      <path d="M0 32 22 38 32 39 16 40 43 50H0ZM120 32 99 39 111 39 95 50H120Z" fill={ink} opacity=".38" />
      <path d="M48 38h9l-2 2h-5zm4-8v7h-4zm1 1v6h3z" fill={ink} />
      {selected && <g>
        <circle cx="14" cy="15" r="9" fill={ink} />
        <path d="m10 15 3 3 5-6" stroke={c.s1} stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round" />
      </g>}
    </svg>
  );
});

export function ThemePreview({ name, title, command, tokens, controls, compact }: {
  name: string; title: string; command: string; tokens: GeneratedThemeTokens; controls?: ComponentChildren; compact?: boolean;
}) {
  const { surfaces: s, inks, accent, borders, status, contrastReport } = tokens;
  const ratio = contrastReport.foregroundOnS1;
  const grade = ratio >= 7 ? 'AAA' : ratio >= 4.5 ? 'AA' : 'LOW';
  const elevations = (
    <span class="oasis-elevations" style={{ borderColor: borders.b2 }}>
      {[s.s0, s.s1, s.s2, s.s3, s.s4].map((color, i) => (
        <i key={i} style={{ background: color }} title={`S${i} · ${color}`} />
      ))}
    </span>
  );
  if (compact) return (
    <figure class="oasis-compare-card" aria-label={title + ' · ' + name} style={{
      background: s.s1, color: inks.foreground, '--preview-muted': inks.secondaryForeground,
    }}>
      <figcaption>
        <span>{title}</span>
        <strong class="oasis-truncate" title={name}>{name}</strong>
      </figcaption>
      <div class="oasis-compare-text">
        <span aria-hidden="true">Aa</span>
        <span class="oasis-mono" title="WCAG">{grade} · {ratio.toFixed(1)}:1</span>
      </div>
      {elevations}
      <span class="oasis-compare-accent oasis-mono" style={{ background: accent.primary, color: accent.primaryForeground }}>
        {accent.primary}
      </span>
    </figure>
  );
  return (
    <figure class="oasis-workbench" aria-label={title + ' · ' + name} style={{
      '--oasis-accent': accent.primary, '--preview-line': borders.b1, '--preview-muted': inks.secondaryForeground,
      background: s.s1, color: inks.foreground, borderColor: borders.b2,
    }}>
      <div class="oasis-preview-rail" style={{ background: s.s0, color: inks.sidebarForeground }}>
        <div class="oasis-preview-dots" aria-hidden="true">
          <i style={{ background: status.error }} /><i style={{ background: status.warning }} /><i style={{ background: status.success }} />
        </div>
        <span><OasisMark size={20} /> Oasis</span>
        <div class="oasis-preview-active" style={{ background: s.s3, borderColor: borders.b1 }} aria-hidden="true">
          <i style={{ background: accent.primary }} />
        </div>
        <i /><i /><i />
      </div>
      <figcaption>
        <div class="oasis-preview-head">
          {controls ?? <span>{title}</span>}
          <span class="oasis-preview-badge" style={{ background: s.s2, borderColor: borders.b1 }}>WCAG {grade} · {ratio.toFixed(1)}:1</span>
        </div>
        <div class="oasis-preview-thread">
          <span style={{ background: s.s3, borderColor: borders.b1 }}>{name}</span>
          <div>
            <OasisMark size={26} />
            <code style={{ background: s.s2, borderColor: borders.b1 }}>
              <span style={{ color: accent.link }}>$ </span>agy-oasis theme {command}
            </code>
          </div>
        </div>
        <div class="oasis-preview-composer" style={{ background: s.s3, borderColor: borders.b2 }}>
          {elevations}
          <span class="oasis-mono" style={{ color: inks.secondaryForeground }}>{accent.primary}</span>
          <span style={{ background: accent.primary, color: accent.primaryForeground }} aria-hidden="true">↑</span>
        </div>
      </figcaption>
    </figure>
  );
}
