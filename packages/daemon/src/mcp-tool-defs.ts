import {
  OASIS_ATELIER_RESOURCE_URI,
  OASIS_CARD_RESOURCE_URI,
  OASIS_COCKPIT_RESOURCE_URI,
} from './mcp-app-resources.js';

export interface McpToolDefinition {
  name: string;
  title?: string;
  description: string;
  inputSchema: Record<string, unknown>;
  _meta?: Record<string, unknown>;
}

export interface McpToolCallResult {
  content: Array<{ type: 'text'; text: string }>;
  structuredContent?: Record<string, unknown>;
  isError?: boolean;
}

export interface ExternalAgentAdapter {
  listWorkers(args: Record<string, unknown>): Promise<Record<string, unknown>>;
  ask(args: Record<string, unknown>): Promise<Record<string, unknown>>;
  runWorker(args: Record<string, unknown>): Promise<Record<string, unknown>>;
  waitWorkers(args: Record<string, unknown>): Promise<Record<string, unknown>>;
}

// Inline-only MCP App card metadata (never registers redundant global/aux_pane entrypoints).
const INLINE_CARD_META = {
  ui: { resourceUri: OASIS_CARD_RESOURCE_URI },
};

// Dedicated side-pane entrypoints (zero `global` entrypoints while `sidecar.json` ships -> no duplicate sidebar icon).
const COCKPIT_PANE_META = {
  ui: { resourceUri: OASIS_COCKPIT_RESOURCE_URI },
  'com.google.antigravity/ui': {
    entrypoints: [
      { type: 'aux_pane', title: 'Oasis Cockpit', hideFloatingComposer: true },
    ],
  },
};

const ATELIER_PANE_META = {
  ui: { resourceUri: OASIS_ATELIER_RESOURCE_URI },
  'com.google.antigravity/ui': {
    entrypoints: [
      { type: 'aux_pane', title: 'Oasis Atelier', hideFloatingComposer: true },
    ],
  },
};

// Hidden from the model; callable exclusively by Oasis MCP App views via `app.callServerTool`.
const APP_ONLY_META = {
  ui: { visibility: ['app'] },
};

export const OASIS_MCP_TOOLS: readonly McpToolDefinition[] = [
  {
    name: 'oasis_status',
    title: 'Oasis Status',
    description: 'Inspect current Oasis scene preset, active App+CLI sessions, installed packs, rules, and today focus chronometer.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    _meta: INLINE_CARD_META,
  },
  {
    name: 'oasis_open_cockpit',
    title: 'Oasis Cockpit',
    description: 'Open the interactive Oasis Cockpit side pane showing live App+CLI sessions, 5h/7d quotas, focus progress, and external workers.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    _meta: COCKPIT_PANE_META,
  },
  {
    name: 'oasis_open_atelier',
    title: 'Oasis Atelier',
    description: 'Open the interactive Oasis Atelier side pane to browse all 42 OKLCH theme families, chat bubble styles, and prose optics.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    _meta: ATELIER_PANE_META,
  },
  {
    name: 'oasis_set_scene',
    title: 'Set Oasis Scene',
    description: 'Switch Oasis progressive scene preset (zen, studio, or stage) and optionally toggle audio mute.',
    inputSchema: {
      type: 'object',
      properties: {
        scene: { type: 'string', enum: ['zen', 'studio', 'stage'] },
        muted: { type: 'boolean' },
      },
      required: ['scene'],
      additionalProperties: false,
    },
    _meta: INLINE_CARD_META,
  },
  {
    name: 'oasis_create_pack',
    title: 'Create Oasis Pack',
    description: 'Validate and persist an Oasis pack (entity, sound, theme, scene, or rules) under ~/.gemini/oasis/packs/.',
    inputSchema: {
      type: 'object',
      properties: {
        pack: { type: 'object', description: 'Validated pack manifest matching AnyPackSchema.' },
      },
      required: ['pack'],
      additionalProperties: false,
    },
  },
  {
    name: 'oasis_update_rules',
    title: 'Update Reactive Rules',
    description: 'Save a reactive rules pack reacting to Antigravity lifecycle hooks.',
    inputSchema: {
      type: 'object',
      properties: {
        packId: { type: 'string', default: 'user-rules' },
        name: { type: 'string', default: 'User Reactive Rules' },
        rules: { type: 'array', items: { type: 'object' } },
      },
      required: ['rules'],
      additionalProperties: false,
    },
  },
  {
    name: 'oasis_focus_recap',
    title: 'Oasis Focus Recap',
    description: 'Return daily Focus Chronometer stats, Terrarium progression, and App+CLI token/cost recap.',
    inputSchema: {
      type: 'object',
      properties: {
        days: { type: 'number', minimum: 1, maximum: 90 },
      },
      additionalProperties: false,
    },
    _meta: INLINE_CARD_META,
  },
  {
    name: 'oasis_search_history',
    title: 'Search Conversation History',
    description: 'Search local Antigravity App and CLI transcripts, artifacts, code blocks, and command logs.',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', minLength: 1 },
        scope: { type: 'string', enum: ['all', 'transcript', 'artifact', 'code', 'command'] },
        limit: { type: 'number', minimum: 1, maximum: 50 },
      },
      required: ['query'],
      additionalProperties: false,
    },
  },
  {
    name: 'external_list_workers',
    title: 'List External Subagent Workers',
    description: 'Inspect configured external subagent backends (Codex, Claude Code, Custom API, Companion) and active/recent worker sessions.',
    inputSchema: {
      type: 'object',
      properties: {
        conversationId: { type: 'string' },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'external_ask',
    title: 'Ask External Subagent',
    description: 'Send a fast single-turn prompt to an external subagent backend.',
    inputSchema: {
      type: 'object',
      properties: {
        target: { type: 'string' },
        prompt: { type: 'string' },
        systemPrompt: { type: 'string' },
        reasoningEffort: { type: 'string', enum: ['minimal', 'none', 'low', 'medium', 'high', 'xhigh'] },
        cwd: { type: 'string' },
      },
      required: ['prompt'],
      additionalProperties: false,
    },
  },
  {
    name: 'external_worker_run',
    title: 'Run External Worker',
    description: 'Start or inspect a tracked background external subagent worker session.',
    inputSchema: {
      type: 'object',
      properties: {
        target: { type: 'string' },
        prompt: { type: 'string' },
        sessionId: { type: 'string' },
        conversationId: { type: 'string' },
        waitOnly: { type: 'boolean' },
        waitMs: { type: 'number', minimum: 0, maximum: 600000 },
        cwd: { type: 'string' },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'external_wait_workers',
    title: 'Wait for External Workers',
    description: 'Await completion of a batch of external subagent worker sessions.',
    inputSchema: {
      type: 'object',
      properties: {
        members: { type: 'array', items: { type: 'string' } },
        until: { type: 'string', enum: ['any', 'all'] },
        waitMs: { type: 'number', minimum: 0, maximum: 600000 },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'oasis_app_snapshot',
    title: 'Oasis App Snapshot',
    description: 'App-only live Cockpit telemetry snapshot (sessions, quotas, focus, 7d usage, external workers).',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    _meta: APP_ONLY_META,
  },
  {
    name: 'oasis_app_theme_catalog',
    title: 'Oasis App Theme Catalog',
    description: 'App-only 42-family OKLCH theme catalog and current Atelier configuration.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    _meta: APP_ONLY_META,
  },
  {
    name: 'oasis_app_apply_atelier',
    title: 'Apply Oasis Atelier Settings',
    description: 'App-only eager persistence for Oasis theme preset, polarity, surface, bubble style, and typography optics.',
    inputSchema: {
      type: 'object',
      properties: {
        preset: { type: 'string' },
        mode: { type: 'string', enum: ['auto', 'light', 'dark'] },
        applyToHost: { type: 'boolean' },
        applyTypographyToHost: { type: 'boolean' },
        surfaceStyle: { type: 'string', enum: ['layered', 'hairline', 'framed', 'flat'] },
        flatBorderless: { type: 'boolean' },
        glassMaterial: { type: 'string', enum: ['opaque', 'subtle', 'liquid'] },
        ambientWash: { type: 'string', enum: ['off', 'subtle', 'luminous'] },
        proseAccent: { type: 'string', enum: ['minimal', 'balanced', 'editorial'] },
        userBubbleStyle: { type: 'string', enum: ['editorial', 'rail', 'plinth', 'etched', 'plain'] },
        surfaceGrain: { type: 'boolean' },
        editorialHeadings: { type: 'boolean' },
        italicComments: { type: 'boolean' },
        fontThicken: { type: 'boolean' },
      },
      additionalProperties: false,
    },
    _meta: APP_ONLY_META,
  },
];
