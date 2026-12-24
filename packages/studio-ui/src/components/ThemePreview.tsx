import { memo } from 'preact/compat';
import type { ComponentChildren } from 'preact';
import type { GeneratedThemeTokens, ThemePresetPreviewSwatches } from '@agy-oasis/theme-engine';
import { OasisMark } from './Icons.js';

// Architectural surface-hierarchy swatch: displays real s0/s1/s2/s3/s4 elevation contrast, accent, and ink clarity.
// Preserves each preset's canonical Light/Dark polarity so Light gallery cards never flip dark under mode:"auto".
export const ThemeSwatch = memo(function ThemeSwatch({ colors, dark, selected, tokens }: {
  colors: ThemePresetPreviewSwatches; dark: boolean; selected?: boolean; tokens?: GeneratedThemeTokens;
}) {
  const live = tokens && (tokens.mode === 'dark') === dark ? tokens : undefined;
  const c = live?.surfaces ?? colors;
  const primary = live?.accent.primary ?? colors.primary;
  const ink = live?.inks.foreground ?? colors.foreground;
  const borderOp = dark ? '.16' : '.16';
  const barLow = dark ? '.22' : '.30';
  const barMid = dark ? '.32' : '.40';
  const barHi = dark ? '.42' : '.50';
  return (
    <svg class="oasis-palette-chip" viewBox="0 0 120 50" preserveAspectRatio="xMidYMid slice" aria-hidden="true"
      style={{ background: c.s1 }}>
      <rect x="0" y="0" width="28" height="50" fill={c.s0} />
      <line x1="28" y1="0" x2="28" y2="50" stroke={ink} stroke-opacity={borderOp} stroke-width=".75" />
      <rect x="6" y="10" width="16" height="3.2" rx="1.6" fill={primary} />
      <rect x="6" y="18" width="13" height="2.2" rx="1.1" fill={ink} opacity={barMid} />
      <rect x="6" y="24" width="10" height="2.2" rx="1.1" fill={ink} opacity={barLow} />
      <rect x="6" y="30" width="14" height="2.2" rx="1.1" fill={ink} opacity={barLow} />
      <rect x="35" y="7" width="78" height="22" rx="3.5" fill={c.s2} stroke={ink} stroke-opacity={borderOp} stroke-width=".75" />
      <rect x="41" y="13" width="28" height="3.4" rx="1.7" fill={primary} />
      <rect x="41" y="20" width="44" height="2.2" rx="1.1" fill={ink} opacity={barMid} />
      <circle cx="98" cy="14.7" r="2.2" fill={c.s4} stroke={ink} stroke-opacity={borderOp} stroke-width=".5" />
      <circle cx="105" cy="14.7" r="2.2" fill={primary} />
      <rect x="35" y="33" width="37" height="11" rx="3" fill={c.s2} stroke={ink} stroke-opacity={borderOp} stroke-width=".7" />
      <rect x="40" y="37.5" width="18" height="2.2" rx="1.1" fill={ink} opacity={barHi} />
      <rect x="76" y="33" width="37" height="11" rx="3" fill={c.s3} stroke={ink} stroke-opacity={borderOp} stroke-width=".7" />
      <rect x="81" y="37.5" width="14" height="2.2" rx="1.1" fill={ink} opacity={barMid} />
      <rect x="98" y="37.5" width="10" height="2.2" rx="1.1" fill={primary} opacity=".75" />
      {selected && <g>
        <circle cx="14" cy="39" r="6.5" fill={ink} />
        <path d="m11 39 2.2 2.2 3.8-4.4" stroke={c.s0} stroke-width="1.6" fill="none" stroke-linecap="round" stroke-linejoin="round" />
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
        <div class="oasis-preview-chrome" aria-hidden="true"><i /><i /><i /></div>
        <span><OasisMark size={16} /> Oasis</span>
        <div class="oasis-preview-nav" aria-hidden="true">
          <div class="oasis-preview-active" style={{ background: s.s2 }}>
            <b style={{ background: accent.primary }} />
            <i style={{ background: inks.foreground }} />
          </div>
          <div class="oasis-preview-slot"><b style={{ background: status.success }} /><i /></div>
          <div class="oasis-preview-slot"><b style={{ background: status.warning }} /><i /></div>
          <div class="oasis-preview-slot"><b style={{ background: borders.b2 }} /><i /></div>
        </div>
        <div class="oasis-preview-meter" aria-hidden="true">
          <span style={{ background: s.s2 }}><i style={{ width: '72%', background: accent.primary }} /></span>
        </div>
      </div>
      <figcaption>
        <div class="oasis-preview-head">
          {controls ?? <span>{title}</span>}
          <span class="oasis-preview-badge" style={{ background: s.s2 }}>WCAG {grade} · {ratio.toFixed(1)}:1</span>
        </div>
        <div class="oasis-preview-thread">
          <span style={{ background: s.s2, borderColor: borders.b1 }}>{name}</span>
          <div>
            <OasisMark size={20} />
            <code style={{ background: s.s0, borderColor: borders.b1 }}>
              <span style={{ color: accent.link }}>$ </span>agy-oasis theme {command}
            </code>
          </div>
        </div>
        <div class="oasis-preview-composer" style={{ background: s.s0, borderColor: borders.b2 }}>
          {elevations}
          <span class="oasis-mono" style={{ color: inks.secondaryForeground }}>{accent.primary}</span>
          <span style={{ background: accent.primary, color: accent.primaryForeground }} aria-hidden="true">↑</span>
        </div>
      </figcaption>
    </figure>
  );
}
