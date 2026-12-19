import type { PriorityLevel, SquadFormation, SubagentOrbiter } from './types.js';

export {
  HEAD_ANCHOR_HD,
  importPrismPetEntityPack,
  resolveCrownPose,
  resolveMilestoneTier,
  type CrownPose,
} from './living-stage-anchors.js';

export interface RelaxableEntry {
  idx: number;
  xPct: number;
  flip?: boolean;
}

export interface SquadSlot {
  edge: 'top' | 'left' | 'right' | 'orbit';
  xPct: number;
  yPct: number;
  flip: boolean;
  orbitAngleDeg?: number;
}

/**
 * 2-Pass 1D Collision-Free Relaxation Solver guaranteeing `|x[a] - x[b]| >= safeGap`
 * within `[minX, maxX]` where `safeGap = min(minGap, (maxX - minX) / max(1, N - 1))`.
 */
export function relaxNonOverlapping1D<T extends RelaxableEntry>(
  entries: T[],
  minGap: number,
  minX: number,
  maxX: number,
): T[] {
  if (entries.length <= 1) {
    if (entries.length === 1) entries[0].xPct = Math.max(minX, Math.min(maxX, entries[0].xPct));
    return entries;
  }
  const span = Math.max(0, maxX - minX);
  const safeGap = Math.min(minGap, span / Math.max(1, entries.length - 1));
  entries.sort((a, b) => a.xPct - b.xPct);

  entries[0].xPct = Math.max(minX, Math.min(maxX, entries[0].xPct));
  for (let i = 1; i < entries.length; i++) {
    if (entries[i].xPct < entries[i - 1].xPct + safeGap) {
      entries[i].xPct = entries[i - 1].xPct + safeGap;
    }
  }
  const last = entries.length - 1;
  if (entries[last].xPct > maxX) {
    entries[last].xPct = maxX;
    for (let j = last - 1; j >= 0; j--) {
      if (entries[j].xPct > entries[j + 1].xPct - safeGap) {
        entries[j].xPct = entries[j + 1].xPct - safeGap;
      }
    }
  }
  for (let k = 0; k < entries.length; k++) {
    entries[k].xPct = Math.max(minX, Math.min(maxX, entries[k].xPct));
  }
  return entries;
}

/**
 * Single-Owner Priority FSM (`0..3`):
 * `3` = user click/huddle/drag, `2` = social theater, `1` = AI hook/step, `0` = rest/gaze.
 */
export class PriorityFsm {
  private currentPriority: PriorityLevel = 0;
  private ownerTag = 'rest';
  private readonly timers: Array<ReturnType<typeof setTimeout>> = [];

  get priority(): PriorityLevel {
    return this.currentPriority;
  }

  get owner(): string {
    return this.ownerTag;
  }

  enter(
    priority: PriorityLevel,
    ownerTag: string,
    applyNow: () => void,
    durationMs: number,
    onReset?: () => void,
  ): boolean {
    if (priority < this.currentPriority) return false;
    this.clearTimers();
    this.currentPriority = durationMs > 0 ? priority : 0;
    this.ownerTag = durationMs > 0 ? ownerTag : 'rest';
    applyNow();
    if (durationMs > 0) {
      this.schedule(() => {
        this.currentPriority = 0;
        this.ownerTag = 'rest';
        onReset?.();
      }, durationMs);
    } else {
      onReset?.();
    }
    return true;
  }

  schedule(fn: () => void, delayMs: number): void {
    const tid = setTimeout(() => {
      const idx = this.timers.indexOf(tid);
      if (idx >= 0) this.timers.splice(idx, 1);
      fn();
    }, delayMs);
    this.timers.push(tid);
  }

  reset(onReset?: () => void): void {
    this.clearTimers();
    this.currentPriority = 0;
    this.ownerTag = 'rest';
    onReset?.();
  }

  clearTimers(): void {
    while (this.timers.length > 0) {
      const tid = this.timers.pop();
      if (tid !== undefined) clearTimeout(tid);
    }
  }
}

export function computeAdaptiveActorSize(
  petScale: 2 | 3 | 4,
  stageWidth: number,
  totalActors: number,
  formation: SquadFormation,
  isMain: boolean,
): number {
  const base = petScale === 2 ? 40 : petScale === 4 ? 64 : 48;
  const crowdMult = totalActors <= 3 ? 1.0 : totalActors <= 6 ? 0.9 : totalActors <= 12 ? 0.78 : 0.66;
  const topN =
    formation === 'aroundBox' && totalActors >= 3
      ? Math.max(1, totalActors - Math.min(4, totalActors >= 6 ? 4 : 2))
      : Math.max(1, totalActors);
  const cardW = Math.max(320, stageWidth || 600);
  const maxPerSlot = Math.floor((cardW * 0.84) / Math.max(1, topN)) - 3;
  const fittedMain = Math.max(24, Math.min(Math.round(base * crowdMult), Math.max(24, maxPerSlot)));
  return isMain ? fittedMain : Math.max(22, Math.round(fittedMain * 0.9));
}

export interface SquadLayoutParams {
  squad: readonly string[];
  formation: SquadFormation;
  stageWidth: number;
  stageHeight: number;
  petScale: 2 | 3 | 4;
  contextPct: number;
  facingLeft: boolean;
  customXPctBySpecies?: Readonly<Record<string, number>>;
  leftMarginPx?: number;
  rightMarginPx?: number;
  subagents?: readonly SubagentOrbiter[];
}

export function computeSquadSlots(params: SquadLayoutParams): SquadSlot[] {
  const { squad, formation, stageWidth, stageHeight, petScale, contextPct, facingLeft } = params;
  const total = squad.length;
  if (total === 0) return [];

  const cardW = Math.max(320, stageWidth || 600);
  const mainPx = computeAdaptiveActorSize(petScale, cardW, total, formation, true);
  const minGap = Math.min(18, Math.max(4.2, ((mainPx + 4) / cardW) * 100));
  const customX = params.customXPctBySpecies ?? {};
  const clampedPct = Math.max(6, Math.min(94, contextPct));
  const slots = new Array<SquadSlot>(total);

  if (formation === 'classicPlayhead') {
    const minX = 5.5;
    const maxX = 94.5;
    const dir = facingLeft ? 1 : -1;
    const back: Array<{ xPct: number; flip: boolean }> = [];
    const front: Array<{ xPct: number; flip: boolean }> = [];
    for (let step = 1; step <= total; step++) {
      const bx = clampedPct + dir * minGap * step;
      if (bx >= minX - 0.2 && bx <= maxX + 0.2) back.push({ xPct: Math.max(minX, Math.min(maxX, bx)), flip: facingLeft });
      const fx = clampedPct - dir * minGap * step;
      if (fx >= minX - 0.2 && fx <= maxX + 0.2) front.push({ xPct: Math.max(minX, Math.min(maxX, fx)), flip: !facingLeft });
    }
    const ordered = [...back, ...front];
    const entries: RelaxableEntry[] = [{ idx: 0, xPct: clampedPct, flip: facingLeft }];
    for (let i = 1; i < total; i++) {
      const pick = ordered[i - 1];
      entries.push(pick ? { idx: i, ...pick } : { idx: i, xPct: minX + (maxX - minX) * (i / Math.max(1, total - 1)), flip: facingLeft });
    }
    relaxNonOverlapping1D(entries, minGap * 0.94, minX, maxX);
    for (const e of entries) slots[e.idx] = { edge: 'top', xPct: e.xPct, yPct: 0, flip: Boolean(e.flip) };
    return slots;
  }

  if (formation === 'aroundBox' && total >= 3) {
    const sidePx = computeAdaptiveActorSize(petScale, cardW, total, formation, false);
    const needMargin = sidePx + 10;
    const maxPerSide = Math.max(0, Math.floor(Math.max(72, stageHeight) / (sidePx * 1.12)));
    const capLeft = (params.leftMarginPx ?? 0) >= needMargin ? maxPerSide : 0;
    const capRight = (params.rightMarginPx ?? 0) >= needMargin ? maxPerSide : 0;
    const leftList: number[] = [];
    const rightList: number[] = [];
    const topIndices: number[] = [];
    const wantSide = Math.min(capLeft + capRight, Math.max(0, total - 1));
    let sideIdx = 0;

    for (let i = 0; i < total; i++) {
      if (typeof customX[squad[i]] === 'number' || i === 0 || i <= total - 1 - wantSide || sideIdx >= wantSide) {
        topIndices.push(i);
        continue;
      }
      if ((sideIdx % 2 === 0 && leftList.length < capLeft) || rightList.length >= capRight) {
        if (leftList.length < capLeft) { leftList.push(i); sideIdx++; } else topIndices.push(i);
      } else if (rightList.length < capRight) {
        rightList.push(i); sideIdx++;
      } else topIndices.push(i);
    }
    leftList.forEach((idx, li) => {
      slots[idx] = { edge: 'left', xPct: 0, yPct: leftList.length === 1 ? 50 : 14 + 72 * (li / (leftList.length - 1)), flip: false };
    });
    rightList.forEach((idx, ri) => {
      slots[idx] = { edge: 'right', xPct: 100, yPct: rightList.length === 1 ? 50 : 14 + 72 * (ri / (rightList.length - 1)), flip: true };
    });
    const topEntries: RelaxableEntry[] = topIndices.map((actorIdx, t) => ({
      idx: actorIdx,
      xPct: typeof customX[squad[actorIdx]] === 'number' ? customX[squad[actorIdx]] : topIndices.length === 1 ? 82 : 10 + 80 * (t / (topIndices.length - 1)),
    }));
    relaxNonOverlapping1D(topEntries, minGap * 0.92, 6, 94);
    for (const item of topEntries) slots[item.idx] = { edge: 'top', xPct: item.xPct, yPct: 0, flip: item.xPct > 52 };
    return slots;
  }

  if (formation === 'subagentOrbit' && total >= 2) {
    const center = Math.max(12, Math.min(88, typeof customX[squad[0]] === 'number' ? customX[squad[0]] : 50));
    const entries: RelaxableEntry[] = [{ idx: 0, xPct: center }];
    for (let i = 1; i < total; i++) {
      const side = i % 2 === 1 ? -1 : 1;
      entries.push({ idx: i, xPct: Math.max(6, Math.min(94, center + side * minGap * 1.15 * Math.ceil(i / 2))) });
    }
    relaxNonOverlapping1D(entries, minGap * 0.9, 6, 94);
    const leadX = entries.find((e) => e.idx === 0)?.xPct ?? center;
    for (const e of entries) {
      slots[e.idx] = {
        edge: 'top',
        xPct: e.xPct,
        yPct: 0,
        flip: e.idx === 0 ? e.xPct > 54 : e.xPct > leadX,
        orbitAngleDeg: e.idx === 0 ? undefined : ((e.idx - 1) / Math.max(1, total - 1)) * 180,
      };
    }
    return slots;
  }

  const entries: RelaxableEntry[] = squad.map((sp, i) => ({
    idx: i,
    xPct:
      typeof customX[sp] === 'number'
        ? customX[sp]
        : total === 1
          ? 85
          : total === 2
            ? i === 0 ? 74 : 26
            : 8 + 84 * ((i === 0 ? Math.floor(total / 2) : i <= Math.floor(total / 2) ? i - 1 : i) / (total - 1)),
  }));
  relaxNonOverlapping1D(entries, minGap * 0.92, 6, 94);
  for (const it of entries) slots[it.idx] = { edge: 'top', xPct: it.xPct, yPct: 0, flip: it.xPct > 54 };
  return slots;
}
