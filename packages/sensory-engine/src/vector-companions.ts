import { buildJoiScene } from './companion-joi.js';
import { buildPupScene } from './companion-pup.js';
import { buildRockyScene } from './companion-rocky.js';
import {
  type VectorCompanionId,
  type VectorCompanionMood,
  type VectorRenderCtx,
  type VectorScene,
  buildSvgFromScene,
  nextDefPrefix,
  serializeSceneToDataUri,
} from './companion-vector-ir.js';
import type { CompanionPose } from './types.js';

export type { VectorCompanionId, VectorCompanionMood };

export interface VectorCompanionMeta {
  readonly id: VectorCompanionId;
  readonly name: string;
  readonly zhName: string;
  readonly subtitle: string;
  readonly zhSubtitle: string;
  readonly accentHex: string;
}

export const VECTOR_COMPANION_IDS: readonly VectorCompanionId[] = Object.freeze(['pup', 'rocky', 'joi']);

export const VECTOR_COMPANION_META: Readonly<Record<VectorCompanionId, VectorCompanionMeta>> = Object.freeze({
  pup: { id: 'pup', name: 'Line Pup', zhName: '线条小狗', subtitle: 'Archival Ink', zhSubtitle: '简约线条', accentHex: '#E07A5F' },
  rocky: { id: 'rocky', name: 'Rocky', zhName: '石头机器人', subtitle: 'Crystal Engineer', zhSubtitle: '石晶工程', accentHex: '#D4A86A' },
  joi: { id: 'joi', name: 'Joi', zhName: '全息伴侣', subtitle: 'Hologram', zhSubtitle: '全息投影', accentHex: '#38BDF8' },
});

export const isVectorCompanionId = (id: string): id is VectorCompanionId => id === 'pup' || id === 'rocky' || id === 'joi';

const MOODS = 'idle working reading waiting complete error sleep'.split(' ');
const QUIPS: Readonly<Record<VectorCompanionId, readonly [string, string]>> = {
  pup: [
    'Tail ready.|Boop!;Paws typing!|Working…;Sniffing…|Tilt.;One ear up!|Ready?;All green!|Woof!;Oops…|Bug!;Loaf… zzz|Nap.',
    '摇尾巴|加好运;敲键盘|赶工;嗅探中|歪头;竖耳朵|等你？;全绿！|汪！;耳朵垂|有Bug;面包卷|暖眠',
  ],
  rocky: [
    'Tap tap.|Good.;Chords…|Fixing!;Scanning…|Question?;Knuckle bump?|Your turn.;Amaze!|Happy!;Bad bad!|Check!;Stone rest.|Cairn.',
    '笃笃|好极了;和弦中|抢修;扫描中|问题？;碰个拳？|轮到你;太棒了！|开心！;糟糕！|校准;石堆眠|待机',
  ],
  joi: [
    'Signal clear.|Ready.;Synced.|Light…;Scanning…|Tracing.;Standing by.|Move?;Luminous.|Done.;Signal split.|Sync…;Standby.|Quiet.',
    '在线|澄明;同步中|光流;扫描稿|解析;候命|请示;澄澈|归位;裂隙|重同步;待机|微光',
  ],
};

export function getVectorCompanionQuip(id: VectorCompanionId, mood: VectorCompanionMood, locale?: string, seed = 0): string {
  const rows = (QUIPS[id] ?? QUIPS.pup)[typeof locale === 'string' && /^zh\b/i.test(locale.trim()) ? 1 : 0].split(';');
  const i = MOODS.indexOf(mood);
  const items = (rows[i < 0 ? 0 : i] ?? rows[0] ?? '').split('|');
  return items[Math.abs(Math.trunc(seed)) % items.length] ?? '';
}

export interface BuildVectorCompanionSvgOptions {
  readonly id: VectorCompanionId;
  readonly mood: VectorCompanionMood;
  readonly pose?: CompanionPose;
  readonly sizePx: number;
  readonly isDark: boolean;
  readonly accentHex?: string;
  readonly gazeX?: number;
  readonly blinking?: boolean;
  readonly phase?: number;
}

const scene = (
  id: VectorCompanionId,
  mood: VectorCompanionMood,
  dk: boolean,
  pfx: string,
  pose?: CompanionPose,
  gazeX = 0,
  bl = false,
  ph = 0,
): VectorScene => {
  const raw = MOODS.indexOf(mood);
  const base = raw < 0 ? 0 : raw;
  const ctx: VectorRenderCtx = {
    mi: pose === 'sleep' ? 6 : base === 0 && pose === 'working' ? 1 : base,
    dg: pose === 'dragged',
    wk: pose === 'walk',
    dk,
    gx: gazeX < -1 ? -1 : gazeX > 1 ? 1 : gazeX,
    bl,
    ph,
    pfx,
  };
  return id === 'rocky' ? buildRockyScene(ctx) : id === 'joi' ? buildJoiScene(ctx) : buildPupScene(ctx);
};

export const buildVectorCompanionSvg = (doc: Document, o: BuildVectorCompanionSvgOptions): SVGSVGElement =>
  buildSvgFromScene(doc, scene(o.id, o.mood, o.isDark, nextDefPrefix(), o.pose, o.gazeX, Boolean(o.blinking), o.phase), o.sizePx, o.id, o.mood);

export const renderVectorCompanionDataUri = (id: VectorCompanionId, mood: VectorCompanionMood = 'idle', isDark = false, _accentHex?: string): string =>
  serializeSceneToDataUri(scene(id, mood, isDark, 'v_'));
