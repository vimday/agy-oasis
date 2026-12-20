import type { GeneratedThemeTokens } from '@agy-oasis/theme-engine';
import { OasisMark } from './Icons.js';

export function ThemePreview({ name, title, command, tokens }: {
  name: string; title: string; command: string; tokens: GeneratedThemeTokens;
}) {
  const { surfaces: s, inks, accent, borders, status, contrastReport } = tokens;
  const ratio = contrastReport.foregroundOnS1;
  const grade = ratio >= 7 ? 'AAA' : ratio >= 4.5 ? 'AA' : 'LOW';
  return (
    <figure class="oasis-workbench" aria-label={title} style={{
      '--oasis-accent': accent.primary, '--preview-line': borders.b1, '--preview-muted': inks.secondaryForeground,
      background: s.s1, color: inks.foreground, borderColor: borders.b2,
    }}>
      <div class="oasis-preview-rail" style={{ background: s.s0, color: inks.sidebarForeground }}>
        <div class="oasis-preview-dots" aria-hidden="true">
          <i style={{ background: status.error }} /><i style={{ background: status.warning }} /><i style={{ background: status.success }} />
        </div>
        <span><OasisMark size={20} /> Oasis</span>
        <div class="oasis-preview-active" style={{ background: s.s3, borderColor: borders.b1 }}>{name}</div>
        <i /><i /><i />
      </div>
      <figcaption>
        <div class="oasis-preview-head">
          <span>{title}</span>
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
          <span class="oasis-elevations" style={{ borderColor: borders.b2 }}>
            {[s.s0, s.s1, s.s2, s.s3, s.s4].map((color, i) => (
              <i key={i} style={{ background: color }} title={`S${i} · ${color}`} />
            ))}
          </span>
          <span class="oasis-mono" style={{ color: inks.secondaryForeground }}>{accent.primary}</span>
          <span style={{ background: accent.primary, color: accent.primaryForeground }} aria-hidden="true">↑</span>
        </div>
      </figcaption>
    </figure>
  );
}
