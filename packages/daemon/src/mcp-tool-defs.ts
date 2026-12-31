import { OASIS_CARD_RESOURCE_URI } from './mcp-app-card.js';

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

// Inline MCP App card metadata (for tools with arguments or chat-inline presentation).
const INLINE_CARD_META = {
  ui: { resourceUri: OASIS_CARD_RESOURCE_URI },
};

// Zero-argument aux_pane + global sidebar entrypoint metadata (unique titles separate from the full Oasis sidecar).
const STATUS_CARD_META = {
  ui: { resourceUri: OASIS_CARD_RESOURCE_URI },
  'com.google.antigravity/ui': {
    entrypoints: [
      { type: 'aux_pane', title: 'Oasis Quick Card', hideFloatingComposer: true },
      { type: 'global', title: 'Oasis Cockpit' },
    ],
  },
};

export const OASIS_MCP_TOOLS: readonly McpToolDefinition[] = [
  {
    name: 'oasis_status',
    title: 'Oasis Status',
    description: 'Inspect current Oasis scene preset, active App+CLI sessions, installed packs, rules, and today focus chronometer.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    _meta: STATUS_CARD_META,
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
];
