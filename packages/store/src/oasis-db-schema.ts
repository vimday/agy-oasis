export interface OasisMigration {
  version: number;
  name: string;
  sql: string;
}

export const OASIS_DB_MIGRATIONS: readonly OasisMigration[] = [
  {
    version: 1,
    name: 'initial_unified_oasis_schema',
    sql: `
      CREATE TABLE IF NOT EXISTS settings (
        key TEXT PRIMARY KEY,
        value_json TEXT NOT NULL,
        updated_at_ms INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS request_events (
        id TEXT PRIMARY KEY,
        conversation_id TEXT NOT NULL,
        source TEXT NOT NULL DEFAULT 'app',
        source_id TEXT NOT NULL DEFAULT '',
        source_label TEXT NOT NULL DEFAULT '',
        account_email TEXT NOT NULL DEFAULT '',
        project_name TEXT NOT NULL DEFAULT '',
        project_path TEXT NOT NULL DEFAULT '',
        model TEXT NOT NULL DEFAULT '',
        response_model TEXT NOT NULL DEFAULT '',
        response_model_full TEXT NOT NULL DEFAULT '',
        model_enum INTEGER,
        api_provider INTEGER,
        service_tier TEXT NOT NULL DEFAULT '',
        role TEXT NOT NULL DEFAULT '',
        kind TEXT NOT NULL DEFAULT '',
        step_index INTEGER,
        timestamp_ms INTEGER NOT NULL,
        input_tokens INTEGER NOT NULL DEFAULT 0,
        cache_read_tokens INTEGER NOT NULL DEFAULT 0,
        output_tokens INTEGER NOT NULL DEFAULT 0,
        thinking_tokens INTEGER NOT NULL DEFAULT 0,
        response_tokens INTEGER NOT NULL DEFAULT 0,
        ttft_ms REAL,
        streaming_ms REAL,
        duration_ms REAL,
        tps_duration_ms REAL,
        tps REAL,
        whole_tps REAL,
        tps_mode TEXT,
        cost_usd REAL,
        status TEXT NOT NULL DEFAULT 'recorded',
        error TEXT NOT NULL DEFAULT '',
        retries INTEGER NOT NULL DEFAULT 0,
        retry_errors_json TEXT NOT NULL DEFAULT '[]',
        extra_json TEXT NOT NULL DEFAULT '{}'
      );
      CREATE INDEX IF NOT EXISTS idx_request_events_ts ON request_events (timestamp_ms DESC);
      CREATE INDEX IF NOT EXISTS idx_request_events_conv ON request_events (conversation_id, timestamp_ms);
      CREATE INDEX IF NOT EXISTS idx_request_events_source_ts ON request_events (source, timestamp_ms DESC);
      CREATE INDEX IF NOT EXISTS idx_request_events_acct_ts ON request_events (account_email, timestamp_ms DESC);

      CREATE TABLE IF NOT EXISTS quota_samples (
        id TEXT NOT NULL,
        reset_time_ms INTEGER NOT NULL,
        account_email TEXT NOT NULL DEFAULT '',
        bucket_id TEXT NOT NULL,
        window TEXT NOT NULL DEFAULT '5h',
        active INTEGER NOT NULL DEFAULT 1,
        last_at_ms INTEGER NOT NULL,
        data_json TEXT NOT NULL,
        PRIMARY KEY (id, reset_time_ms)
      );
      CREATE INDEX IF NOT EXISTS idx_quota_samples_acct ON quota_samples (account_email, last_at_ms DESC);

      CREATE TABLE IF NOT EXISTS quota_snapshots (
        account_email TEXT PRIMARY KEY,
        observed_at_ms INTEGER NOT NULL,
        groups_json TEXT NOT NULL,
        buckets_json TEXT NOT NULL,
        official_json TEXT
      );

      CREATE TABLE IF NOT EXISTS account_timeline (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        email TEXT NOT NULL,
        since_ms INTEGER NOT NULL UNIQUE
      );
      CREATE INDEX IF NOT EXISTS idx_account_timeline_since ON account_timeline (since_ms ASC);

      CREATE TABLE IF NOT EXISTS focus_daily (
        date_key TEXT PRIMARY KEY,
        keystrokes INTEGER NOT NULL DEFAULT 0,
        typed_chars INTEGER NOT NULL DEFAULT 0,
        input_tokens INTEGER NOT NULL DEFAULT 0,
        cache_tokens INTEGER NOT NULL DEFAULT 0,
        output_tokens INTEGER NOT NULL DEFAULT 0,
        active_seconds INTEGER NOT NULL DEFAULT 0,
        turns INTEGER NOT NULL DEFAULT 0,
        hourly_json TEXT NOT NULL DEFAULT '{}',
        updated_at_ms INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS translation_cache (
        cache_key TEXT PRIMARY KEY,
        source_lang TEXT NOT NULL DEFAULT '',
        target_lang TEXT NOT NULL,
        provider TEXT NOT NULL DEFAULT '',
        translated_text TEXT NOT NULL,
        created_at_ms INTEGER NOT NULL,
        last_used_at_ms INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_translation_cache_used ON translation_cache (last_used_at_ms DESC);

      CREATE TABLE IF NOT EXISTS title_cache (
        conversation_id TEXT PRIMARY KEY,
        source_title TEXT NOT NULL,
        target_lang TEXT NOT NULL,
        translated_title TEXT NOT NULL,
        updated_at_ms INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS accounts_meta (
        id TEXT PRIMARY KEY,
        scope TEXT NOT NULL DEFAULT 'local',
        email TEXT NOT NULL,
        name TEXT NOT NULL DEFAULT '',
        alias TEXT NOT NULL DEFAULT '',
        avatar_url TEXT NOT NULL DEFAULT '',
        tier_json TEXT NOT NULL DEFAULT '{}',
        available_models_json TEXT NOT NULL DEFAULT '[]',
        disabled INTEGER NOT NULL DEFAULT 0,
        last_used_at_ms INTEGER,
        synced_at_ms INTEGER,
        extra_json TEXT NOT NULL DEFAULT '{}',
        updated_at_ms INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_accounts_meta_scope_email ON accounts_meta (scope, email);

      CREATE TABLE IF NOT EXISTS hook_events (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        event_name TEXT NOT NULL,
        conversation_id TEXT NOT NULL DEFAULT '',
        transcript_path TEXT NOT NULL DEFAULT '',
        model_name TEXT NOT NULL DEFAULT '',
        cwd TEXT NOT NULL DEFAULT '',
        tool_name TEXT NOT NULL DEFAULT '',
        tool_call_id TEXT NOT NULL DEFAULT '',
        step_idx INTEGER,
        invocation_num INTEGER,
        error_text TEXT NOT NULL DEFAULT '',
        termination_reason TEXT NOT NULL DEFAULT '',
        fully_idle INTEGER,
        continuation_active INTEGER,
        ts_ms INTEGER NOT NULL,
        raw_json TEXT NOT NULL DEFAULT '{}'
      );
      CREATE INDEX IF NOT EXISTS idx_hook_events_ts ON hook_events (ts_ms DESC);
      CREATE INDEX IF NOT EXISTS idx_hook_events_conv_ts ON hook_events (conversation_id, ts_ms DESC);

      CREATE TABLE IF NOT EXISTS external_workers (
        worker_id TEXT PRIMARY KEY,
        backend TEXT NOT NULL,
        owner_conversation_id TEXT NOT NULL DEFAULT '',
        status TEXT NOT NULL DEFAULT 'pending',
        label TEXT NOT NULL DEFAULT '',
        cwd TEXT NOT NULL DEFAULT '',
        pid INTEGER,
        created_at_ms INTEGER NOT NULL,
        updated_at_ms INTEGER NOT NULL,
        finished_at_ms INTEGER,
        result_json TEXT,
        meta_json TEXT NOT NULL DEFAULT '{}'
      );
      CREATE INDEX IF NOT EXISTS idx_external_workers_owner ON external_workers (owner_conversation_id, status);
    `,
  },
  {
    version: 2,
    name: 'telemetry_scan_watermarks',
    sql: `
      CREATE TABLE IF NOT EXISTS scan_watermarks (
        source_key TEXT PRIMARY KEY,
        stamp TEXT NOT NULL,
        last_scanned_at_ms INTEGER NOT NULL,
        extra_json TEXT NOT NULL DEFAULT '{}'
      );
    `,
  },
  {
    version: 3,
    name: 'focus_request_progress',
    sql: `
      ALTER TABLE request_events ADD COLUMN focus_seeded INTEGER NOT NULL DEFAULT 0;
      -- Older clients remembered all IDs in the final minute and an implicit prefix before it.
      WITH cursor AS (
        SELECT value_json AS data FROM settings WHERE key = 'focus_seed_cursor_v1' AND json_valid(value_json)
      )
      UPDATE request_events SET focus_seeded = 1
      WHERE timestamp_ms < (SELECT json_extract(data, '$.lastTsMs') - 60000 FROM cursor)
         OR id IN (SELECT item.value FROM cursor, json_each(cursor.data, '$.ids') item);
      CREATE INDEX IF NOT EXISTS idx_request_events_pending_focus
        ON request_events (timestamp_ms, source) WHERE focus_seeded = 0;
    `,
  },
  {
    version: 4,
    name: 'perf_composite_indexes',
    sql: `
      CREATE INDEX IF NOT EXISTS idx_quota_samples_reset_last
        ON quota_samples (reset_time_ms, last_at_ms DESC);
      CREATE INDEX IF NOT EXISTS idx_external_workers_owner_created
        ON external_workers (owner_conversation_id, created_at_ms DESC);
    `,
  },
];
