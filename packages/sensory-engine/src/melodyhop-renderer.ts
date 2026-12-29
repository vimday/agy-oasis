/**
 * Melody Hop (`melodyhop`) Canvas Renderer — 42px borderless dreamscape music-box ribbon.
 * Layered twilight hills, twinkling firefly canopy, blooming meadow garden, glowing melody
 * constellation, plucked harp strings, sculpted note-pearls/crystal chords/paper lanterns,
 * expressive "Luma" sprite with flowing scarf & harmony tiers, and minimalist 8-pearl phrase HUD.
 */
import { MELODYHOP_HEIGHT, PHRASE_LENGTH, type MelodyBlossom, type MelodyHopState, type MelodyNoteStone, type MelodyTone } from './melodyhop-physics.js';
import { resolveMelodyHopPalette, type MelodyHopPalette } from './melodyhop-palette.js';

export * from './melodyhop-physics.js';
export { resolveMelodyHopPalette, type MelodyHopPalette } from './melodyhop-palette.js';

const STAR_SEEDS = [0.06, 0.14, 0.23, 0.31, 0.39, 0.48, 0.56, 0.64, 0.73, 0.81, 0.89, 0.94] as const;

function toneColor(pal: MelodyHopPalette, tone: MelodyTone): string {
  if (tone === 'warm') return pal.warm;
  if (tone === 'harmony') return pal.harmony;
  if (tone === 'blossom') return pal.blossom;
  if (tone === 'soft') return pal.staff;
  return pal.accent;
}

function drawFourPointStar(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number): void {
  const ir = r * 0.34;
  ctx.beginPath();
  ctx.moveTo(cx, cy - r); ctx.quadraticCurveTo(cx + ir, cy - ir, cx + r, cy);
  ctx.quadraticCurveTo(cx + ir, cy + ir, cx, cy + r); ctx.quadraticCurveTo(cx - ir, cy + ir, cx - r, cy);
  ctx.quadraticCurveTo(cx - ir, cy - ir, cx, cy - r); ctx.closePath();
}

function drawDreamHills(
  ctx: CanvasRenderingContext2D, inset: number, trackW: number, baseY: number, phase: number, energy: number, pal: MelodyHopPalette, isDark: boolean,
): void {
  const steps = Math.max(24, Math.min(48, Math.floor(trackW / 14)));
  for (let layer = 0; layer < 2; layer++) {
    const col = layer === 0 ? pal.hillFar : pal.hillNear;
    const maxH = layer === 0 ? 15.5 : 9.8;
    const freq = layer === 0 ? 1.55 : 2.35;
    const shift = phase * (layer === 0 ? 0.55 : 1.05) + layer * 2.1;
    const topAlpha = (layer === 0 ? (isDark ? 0.13 : 0.11) : (isDark ? 0.17 : 0.14)) + energy * 0.06;
    const grad = ctx.createLinearGradient(0, baseY - maxH, 0, baseY + 2);
    grad.addColorStop(0, `rgba(${col},${topAlpha.toFixed(3)})`);
    grad.addColorStop(1, `rgba(${col},0)`);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(inset, baseY + 1);
    for (let i = 0; i <= steps; i++) {
      const u = i / steps, px = inset + u * trackW, env = Math.sin(u * Math.PI);
      const ridge = (0.55 + 0.32 * Math.sin(u * Math.PI * 2 * freq + shift) + 0.16 * Math.cos(u * Math.PI * 4.2 + shift * 1.4)) * maxH * env;
      ctx.lineTo(px, baseY - Math.max(0.5, ridge));
    }
    ctx.lineTo(inset + trackW, baseY + 1);
    ctx.closePath();
    ctx.fill();
  }
}

function drawBlossom(ctx: CanvasRenderingContext2D, inset: number, trackW: number, baseY: number, b: MelodyBlossom, pal: MelodyHopPalette, isDark: boolean): void {
  const bx = inset + b.x * trackW, g = b.grow, stemH = b.height * g;
  const tipX = bx + b.sway * stemH, tipY = baseY - stemH;
  const col = b.tone === 'warm' ? pal.warm : b.tone === 'blossom' ? pal.blossom : pal.accent;
  ctx.strokeStyle = `rgba(${pal.staff},${(g * (isDark ? 0.42 : 0.38)).toFixed(3)})`;
  ctx.lineWidth = 0.85; ctx.beginPath(); ctx.moveTo(bx, baseY); ctx.quadraticCurveTo(bx + b.sway * 2, baseY - stemH * 0.5, tipX, tipY); ctx.stroke();
  const pr = 1.75 * g;
  ctx.fillStyle = `rgba(${col},${(g * (isDark ? 0.78 : 0.74)).toFixed(3)})`;
  for (let p = 0; p < b.petals; p++) {
    const a = (Math.PI * 2 * p) / b.petals + b.sway;
    ctx.beginPath(); ctx.arc(tipX + Math.cos(a) * pr * 0.78, tipY + Math.sin(a) * pr * 0.78, pr * 0.56, 0, Math.PI * 2); ctx.fill();
  }
  ctx.fillStyle = `rgba(${pal.specular},${(g * 0.92).toFixed(3)})`;
  ctx.beginPath(); ctx.arc(tipX, tipY, pr * 0.42, 0, Math.PI * 2); ctx.fill();
}

function drawStone(
  ctx: CanvasRenderingContext2D, sx: number, sy: number, baseY: number, topY: number, st: MelodyNoteStone,
  wavePhase: number, pal: MelodyHopPalette, isDark: boolean,
): void {
  const fade = st.collected ? st.bloom : 1;
  const col = st.kind === 'phrase' || st.kind === 'lantern' ? pal.warm : st.kind === 'chord' ? pal.blossom : pal.accent;
  const r = st.radius * (st.collected ? 1 + (1 - st.bloom) * 0.7 : 1);

  // Delicate harp-string with live lateral pluck oscillation
  const pluckAmp = st.pluck * Math.sin(wavePhase * 14 + st.midi) * 3.4;
  ctx.strokeStyle = `rgba(${col},${(fade * (st.pluck > 0 ? 0.58 : isDark ? 0.24 : 0.22)).toFixed(3)})`;
  ctx.lineWidth = st.pluck > 0 ? 1.0 : 0.7;
  ctx.beginPath(); ctx.moveTo(sx, sy + r); ctx.quadraticCurveTo(sx + pluckAmp, (sy + r + baseY) * 0.5, sx, baseY); ctx.stroke();

  // Soft outer luminous bloom
  ctx.fillStyle = `rgba(${col},${(fade * (isDark ? 0.28 : 0.22)).toFixed(3)})`;
  ctx.beginPath(); ctx.arc(sx, sy, r * 2.1, 0, Math.PI * 2); ctx.fill();

  if (st.kind === 'phrase') {
    ctx.strokeStyle = `rgba(${pal.warm},${(fade * 0.85).toFixed(3)})`; ctx.lineWidth = 1.1;
    ctx.beginPath(); ctx.arc(sx, sy, r * 1.45, Math.PI, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = `rgba(${pal.specular},${(fade * 0.95).toFixed(3)})`;
    drawFourPointStar(ctx, sx, sy, r * 1.18); ctx.fill();
  } else if (st.kind === 'chord') {
    ctx.fillStyle = `rgba(${pal.core},${(fade * 0.94).toFixed(3)})`;
    ctx.strokeStyle = `rgba(${pal.warm},${(fade * 0.92).toFixed(3)})`; ctx.lineWidth = 1.0;
    drawFourPointStar(ctx, sx, sy, r * 1.35); ctx.fill(); ctx.stroke();
  } else if (st.kind === 'lantern') {
    // Charming miniature paper lantern + roof cap + tassel
    ctx.strokeStyle = `rgba(${pal.hud},${(fade * 0.72).toFixed(3)})`; ctx.lineWidth = 1.0;
    ctx.beginPath(); ctx.moveTo(sx - r * 0.85, sy - r * 0.9); ctx.lineTo(sx + r * 0.85, sy - r * 0.9); ctx.stroke();
    ctx.fillStyle = `rgba(${pal.warm},${(fade * 0.92).toFixed(3)})`;
    ctx.strokeStyle = `rgba(${pal.accent},${(fade * 0.75).toFixed(3)})`; ctx.lineWidth = 0.9;
    ctx.beginPath(); ctx.ellipse(sx, sy, r * 0.85, r * 1.05, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = `rgba(${pal.specular},${(fade * 0.88).toFixed(3)})`;
    ctx.beginPath(); ctx.arc(sx, sy - 0.3, r * 0.38, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = `rgba(${pal.blossom},${(fade * 0.82).toFixed(3)})`; ctx.lineWidth = 0.8;
    ctx.beginPath(); ctx.moveTo(sx, sy + r * 1.05); ctx.lineTo(sx + Math.sin(wavePhase * 2) * 1.1, sy + r * 1.85); ctx.stroke();
  } else {
    // Sculpted dewdrop note pearl with specular highlight
    ctx.fillStyle = `rgba(${pal.core},${(fade * 0.94).toFixed(3)})`;
    ctx.strokeStyle = `rgba(${col},${(fade * 0.94).toFixed(3)})`; ctx.lineWidth = 1.1;
    ctx.beginPath(); ctx.arc(sx, sy, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = `rgba(${pal.warm},${(fade * 0.9).toFixed(3)})`;
    ctx.beginPath(); ctx.arc(sx - r * 0.32, sy - r * 0.34, r * 0.28, 0, Math.PI * 2); ctx.fill();
  }

  if (st.tag && !st.collected && typeof ctx.fillText === 'function') {
    ctx.font = '600 6.5px ui-monospace,SFMono-Regular,Menlo,monospace';
    ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
    ctx.fillStyle = `rgba(${pal.hud},${(fade * 0.92).toFixed(3)})`;
    ctx.fillText(st.tag, sx, Math.max(topY + 9.5, sy - r - 2.2));
  }
}

function drawLuma(
  ctx: CanvasRenderingContext2D, x: number, y: number, state: MelodyHopState, pal: MelodyHopPalette, isDark: boolean,
): void {
  const sx = 1 - state.squash * 0.32, sy = 1 + state.squash * 0.32;
  const spin = state.twirl > 0.02 ? (1 - state.twirl) * Math.PI * 2 : 0;
  ctx.save();
  ctx.translate(x, y - 4.4);
  if (state.tilt || spin) ctx.rotate(state.tilt + spin);
  ctx.scale(sx, sy);

  // Soft moonlight + harmony-tier aura
  const auraR = 6.8 + state.energy * 2.8 + state.harmonyTier * 0.9 + state.phraseFlash * 3.5;
  const aura = ctx.createRadialGradient(0, 0, 0.8, 0, 0, auraR);
  aura.addColorStop(0, `rgba(${pal.warm},${(0.36 + state.energy * 0.24 + state.phraseFlash * 0.25).toFixed(3)})`);
  aura.addColorStop(0.55, `rgba(${state.harmonyTier >= 2 ? pal.blossom : pal.accent},${(0.20 + state.energy * 0.16).toFixed(3)})`);
  aura.addColorStop(1, `rgba(${pal.accent},0)`);
  ctx.fillStyle = aura;
  ctx.beginPath(); ctx.arc(0, 0, auraR, 0, Math.PI * 2); ctx.fill();

  // Harmony Tier >= 2 floating celestial halo / crown star
  if (state.harmonyTier >= 2) {
    ctx.strokeStyle = `rgba(${pal.warm},${(isDark ? 0.72 : 0.66).toFixed(3)})`;
    ctx.lineWidth = 0.85;
    ctx.beginPath(); ctx.ellipse(0, -6.4, 3.6, 1.15, -0.08, 0, Math.PI * 2); ctx.stroke();
    if (state.harmonyTier >= 3) {
      ctx.fillStyle = `rgba(${pal.warm},0.95)`;
      drawFourPointStar(ctx, -3.9, -6.9, 1.85); ctx.fill();
    }
  }

  // Plump musical-spirit body
  ctx.fillStyle = `rgba(${pal.core},${isDark ? '0.97' : '0.95'})`;
  ctx.strokeStyle = `rgba(${pal.accent},${isDark ? '0.94' : '0.90'})`;
  ctx.lineWidth = 1.25;
  ctx.beginPath(); ctx.ellipse(0, 0.4, 4.3, 3.5, -0.14, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

  // Delicate blush dot
  ctx.fillStyle = `rgba(${pal.blossom},${isDark ? '0.62' : '0.52'})`;
  ctx.beginPath(); ctx.arc(2.2, 1.1, 0.95, 0, Math.PI * 2); ctx.fill();

  // Expressive eye: cheerful curved ^ smile on chords/phrases/catches, sparkling dot otherwise
  if (state.smile > 0.08) {
    ctx.strokeStyle = `rgba(${pal.eye},0.92)`; ctx.lineWidth = 1.05; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(1.3, 0.25, 1.15, Math.PI * 1.12, Math.PI * 1.88); ctx.stroke();
  } else {
    ctx.fillStyle = `rgba(${pal.eye},0.92)`;
    ctx.beginPath(); ctx.arc(1.35, -0.1, 0.85, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.beginPath(); ctx.arc(1.55, -0.35, 0.3, 0, Math.PI * 2); ctx.fill();
  }

  // Graceful eighth-note musical crest curl
  ctx.strokeStyle = `rgba(${pal.warm},${isDark ? '0.96' : '0.90'})`;
  ctx.lineWidth = 1.15; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(2.8, -0.8); ctx.lineTo(2.8, -6.2); ctx.quadraticCurveTo(6.2, -5.4, 5.1, -2.9); ctx.stroke();
  ctx.restore();
}

export function drawMelodyHopStage(
  ctx: CanvasRenderingContext2D, width: number, height: number, padX: number, state: MelodyHopState, isDark: boolean, accentHex?: string,
): void {
  const inset = Math.max(12, Math.round(padX)), trackW = Math.max(120, width - inset * 2);
  const stageH = Math.min(MELODYHOP_HEIGHT, Math.max(24, height));
  const topY = height - stageH, baseY = height - 4.2;
  const energy = Math.max(0, Math.min(1, state.energy)), pal = resolveMelodyHopPalette(isDark, accentHex);

  // 1. Dreamscape twilight hills + twinkling firefly star canopy
  drawDreamHills(ctx, inset, trackW, baseY, state.hillsPhase, energy, pal, isDark);
  for (let i = 0; i < STAR_SEEDS.length; i++) {
    const sx = inset + STAR_SEEDS[i] * trackW;
    const sy = topY + 6.5 + ((i * 19 + 5) % 13);
    const twinkle = 0.24 + 0.36 * (0.5 + 0.5 * Math.sin(state.wavePhase * 0.7 + i * 1.9)) + energy * 0.24 + state.phraseFlash * 0.25;
    ctx.fillStyle = `rgba(${i % 3 === 0 ? pal.warm : i % 2 === 0 ? pal.harmony : pal.accent},${Math.min(0.92, twinkle).toFixed(3)})`;
    if (i % 4 === 0) { drawFourPointStar(ctx, sx, sy, 1.55 + energy * 0.55); ctx.fill(); }
    else { ctx.beginPath(); ctx.arc(sx, sy, 0.75 + (i % 2) * 0.3, 0, Math.PI * 2); ctx.fill(); }
  }

  // 2. Two luminous undulating harmonic staff ribbons
  const steps = Math.max(26, Math.min(58, Math.floor(trackW / 12)));
  for (let line = 0; line < 2; line++) {
    const yOff = line === 0 ? baseY : baseY - 10.5;
    const amp = (line === 0 ? 1.2 : 1.9) + energy * (line === 0 ? 1.1 : 1.55);
    const freq = line === 0 ? 2.2 : 1.65;
    const alpha = (line === 0 ? (isDark ? 0.42 : 0.38) : (isDark ? 0.19 : 0.17)) + energy * 0.22 + state.phraseFlash * 0.2;
    const lg = ctx.createLinearGradient(inset, yOff, inset + trackW, yOff);
    lg.addColorStop(0, `rgba(${pal.staff},0)`);
    lg.addColorStop(0.14, `rgba(${line === 0 ? pal.accent : pal.harmony},${Math.min(0.92, alpha).toFixed(3)})`);
    lg.addColorStop(0.5, `rgba(${line === 0 ? pal.warm : pal.blossom},${Math.min(0.95, alpha * 1.25).toFixed(3)})`);
    lg.addColorStop(0.86, `rgba(${line === 0 ? pal.harmony : pal.accent},${Math.min(0.92, alpha).toFixed(3)})`);
    lg.addColorStop(1, `rgba(${pal.staff},0)`);
    ctx.strokeStyle = lg; ctx.lineWidth = line === 0 ? 1.2 : 0.75;
    ctx.beginPath();
    for (let i = 0; i <= steps; i++) {
      const u = i / steps, px = inset + u * trackW;
      const py = yOff + Math.sin(u * Math.PI * 2 * freq + state.wavePhase + line * 1.5) * amp * Math.sin(u * Math.PI);
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.stroke();
  }

  // 3. Persistent meadow garden blossoms + live melody constellation curve
  for (const b of state.blossoms) drawBlossom(ctx, inset, trackW, baseY, b, pal, isDark);
  if (state.constellation.length >= 2) {
    ctx.save(); ctx.lineCap = 'round';
    for (let i = 1; i < state.constellation.length; i++) {
      const a = state.constellation[i - 1], b = state.constellation[i];
      const ax = inset + a.x * trackW, ay = Math.max(topY + 5, baseY - a.y);
      const bx = inset + b.x * trackW, by = Math.max(topY + 5, baseY - b.y);
      const alpha = Math.min(a.alpha, b.alpha) * (isDark ? 0.56 : 0.48);
      ctx.strokeStyle = `rgba(${pal.warm},${alpha.toFixed(3)})`; ctx.lineWidth = 0.9;
      ctx.beginPath(); ctx.moveTo(ax, ay); ctx.quadraticCurveTo((ax + bx) * 0.5, Math.min(ay, by) - 2.4, bx, by); ctx.stroke();
    }
    ctx.restore();
  }

  // 4. Concentric sound ripples & sculpted musical stones / lanterns
  for (const rp of state.ripples) {
    const rx = inset + rp.x * trackW, ry = baseY - rp.y, fade = Math.max(0, 1 - rp.age);
    ctx.strokeStyle = `rgba(${toneColor(pal, rp.tone)},${(fade * (isDark ? 0.68 : 0.60)).toFixed(3)})`;
    ctx.lineWidth = Math.max(0.65, 1.35 * fade);
    ctx.beginPath(); ctx.arc(rx, ry, 1.8 + rp.age * rp.maxR, 0, Math.PI * 2); ctx.stroke();
  }
  for (const st of state.stones) {
    const sx = inset + st.x * trackW;
    if (sx < inset - 10 || sx > inset + trackW + 10) continue;
    drawStone(ctx, sx, Math.max(topY + 6.5, baseY - st.pitchY), baseY, topY, st, state.wavePhase, pal, isDark);
  }

  // 5. Flowing musical ribbon scarf trail + Expressive Luma sprite
  const lx = inset + state.hopperX * trackW, ly = baseY - state.hopY;
  if (state.trail.length >= 2) {
    const tail = state.trail[0]!, col = state.harmonyTier >= 2 ? pal.blossom : state.harmonyTier >= 1 ? pal.harmony : pal.warm;
    const sg = ctx.createLinearGradient(inset + tail.x * trackW, baseY - tail.y - 3.6, lx, ly - 3.6);
    sg.addColorStop(0, `rgba(${col},0)`); sg.addColorStop(0.6, `rgba(${col},0.55)`); sg.addColorStop(1, `rgba(${pal.warm},0.85)`);
    ctx.strokeStyle = sg; ctx.lineWidth = 2.0 + state.harmonyTier * 0.35; ctx.lineCap = 'round';
    ctx.beginPath();
    for (let i = 0; i < state.trail.length; i++) {
      const tx = inset + state.trail[i]!.x * trackW, ty = baseY - state.trail[i]!.y - 3.6;
      if (i === 0) ctx.moveTo(tx, ty); else ctx.lineTo(tx, ty);
    }
    ctx.lineTo(lx - 2.5, ly - 3.6); ctx.stroke();
  }
  for (const dot of state.trail) {
    ctx.fillStyle = `rgba(${pal.warm},${(dot.alpha * 0.78).toFixed(3)})`;
    ctx.beginPath(); ctx.arc(inset + dot.x * trackW, baseY - dot.y - 3.6, dot.r * (0.45 + dot.alpha * 0.45), 0, Math.PI * 2); ctx.fill();
  }
  drawLuma(ctx, lx, ly, state, pal, isDark);

  // 6. Four-point stardust sparkles & floating ♪ / ♫ / ✦ glyphs
  for (const sp of state.sparkles) {
    const fade = Math.max(0, 1 - sp.age);
    ctx.fillStyle = `rgba(${toneColor(pal, sp.tone)},${(fade * 0.94).toFixed(3)})`;
    drawFourPointStar(ctx, inset + sp.x * trackW, Math.max(topY + 4, baseY - sp.y), sp.size * (0.5 + fade * 0.65));
    ctx.fill();
  }
  if (typeof ctx.fillText === 'function') {
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (const g of state.glyphs) {
      const fade = Math.max(0, 1 - g.age);
      ctx.font = '600 9px ui-sans-serif,-apple-system,sans-serif';
      ctx.fillStyle = `rgba(${toneColor(pal, g.tone)},${(fade * 0.94).toFixed(3)})`;
      ctx.fillText(g.glyph, inset + g.x * trackW, Math.max(topY + 5, baseY - g.y));
    }
  }

  // 7. Minimalist musical micro-HUD + 8-pearl phrase progress strip on right rail
  if (typeof ctx.fillText === 'function' && trackW >= 150) {
    const hudX = Math.min(inset + trackW - 4, width - Math.max(inset + 6, width * 0.055));
    const active = state.speed > 0.015 || state.aiWorking || energy > 0.05 || state.phraseFlash > 0.05;
    const hudA = active ? (isDark ? 0.90 : 0.92) : (isDark ? 0.48 : 0.56);
    const phraseBadge = state.phraseFlash > 0.15 ? `✦ PHRASE ${state.phrasesCompleted}` : state.phrasesCompleted > 0 ? `✦×${state.phrasesCompleted}` : '';
    const noteText = state.lastNoteLabel ? `♪ ${state.lastNoteLabel}` : '♪';
    const parts = [state.aiTag, noteText, phraseBadge || (state.notesPlayed > 0 ? String(state.notesPlayed) : '')].filter(Boolean);
    ctx.font = '600 8px ui-monospace,SFMono-Regular,Menlo,monospace';
    ctx.textAlign = 'right'; ctx.textBaseline = 'top';
    ctx.fillStyle = `rgba(${state.phraseFlash > 0.15 ? pal.warm : pal.hud},${hudA.toFixed(3)})`;
    ctx.fillText(parts.join(' · '), hudX, topY + 6.5);

    // 8 minimalist phrase pearls right below the note readout
    const dotY = topY + 18.0, gap = 4.6, filled = state.phraseFlash > 0.15 ? PHRASE_LENGTH : state.phraseProgress;
    for (let i = 0; i < PHRASE_LENGTH; i++) {
      const dx = hudX - (PHRASE_LENGTH - 1 - i) * gap - 1.5;
      const lit = i < filled;
      ctx.fillStyle = lit ? `rgba(${pal.warm},${Math.min(0.95, hudA + 0.08).toFixed(3)})` : `rgba(${pal.staff},${(hudA * 0.34).toFixed(3)})`;
      ctx.beginPath(); ctx.arc(dx, dotY, lit ? 1.45 : 1.0, 0, Math.PI * 2); ctx.fill();
    }
  }
}
