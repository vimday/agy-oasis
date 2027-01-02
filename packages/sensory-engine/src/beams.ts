export {
  BEAM_FRAG_SRC,
  BEAM_MONOCHROME_LIGHT,
  BEAM_PALETTES,
  BEAM_QUOTA_PALETTES,
  BEAM_VERT_SRC,
  WebGLBorderBeamEngine,
  resolveBeamColors,
  type BorderBeamConfig,
  type Rgba4,
} from './webgl-border-beam.js';

export {
  SIDEBAR_BEAM_MONOCHROME_LIGHT,
  SIDEBAR_BEAM_PALETTES,
  SIDEBAR_QUOTA_TONE_COLORS,
  SidebarBeamController,
  buildSidebarBeamStylesheet,
  type SidebarBeamConfig,
} from './sidebar-beam.js';

export {
  PERIMETER_RING_CSS,
  PERIMETER_TYPING_IDLE_MS,
  PerimeterRingController,
  computeBottomEdgeGlintPct,
  computePerimeterSpeedTier,
  computeTopEdgeGlintPct,
  pointOnRoundedRect,
  resolvePerimeterStops,
  type PerimeterRingRenderState,
  type PerimeterRingStops,
  type PerimeterSpeedTier,
  type RoundedRectGeom,
} from './perimeter-ring.js';
