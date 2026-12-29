import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);

let sqliteModule: { DatabaseSync?: new (path: string) => any } | null = null;
try {
  sqliteModule = require('node:sqlite');
} catch {
  sqliteModule = null;
}

export type TrainRecordKind =
  | 'discord_alias'
  | 'stt_correction'
  | 'tts_preference'
  | 'frequent_command';

export interface AppSettingsRecord {
  userName: string;
  voiceTone: 'warm_concise' | 'direct_fast' | 'expressive';
  discordAlertStyle: 'full_readout' | 'sender_preview' | 'silent_toast';
  profileNotes: string;
  setupCompleted: boolean;
  autoConnectWeb: boolean;
  autoConnectDesktop: boolean;
  pcBootGreetingEnabled: boolean;
  minimizeToTray: boolean;
  autoTrainEnabled: boolean;
  wakeChimeEnabled: boolean;
  wakeWordEnabled: boolean;
  webAppUrl: string;
  lastBootGreetingLine: string;
  lastBootSessionGreeted: string;
  agentPort: number;
  autoModelRouting?: boolean;
  manualModelOverride?: string;
  defaultProjectsDir?: string;
  allowPaidModels?: boolean;
  autoCheckGithubUpdates?: boolean;
  updatedAt: string;
}

export interface TrainRecordEntry {
  id: string;
  kind: TrainRecordKind;
  inputKey: string;
  targetValue: string;
  metadata: Record<string, unknown>;
  confidence: number;
  hits: number;
  verified: boolean;
  createdAt: string;
  updatedAt: string;
}

export const ALLOWED_TRAIN_KINDS = new Set<TrainRecordKind>([
  'discord_alias',
  'stt_correction',
  'tts_preference',
  'frequent_command',
]);

export const DEFAULT_APP_SETTINGS: AppSettingsRecord = {
  userName: 'Alex',
  voiceTone: 'warm_concise',
  discordAlertStyle: 'full_readout',
  profileNotes: '',
  setupCompleted: false,
  autoConnectWeb: true,
  autoConnectDesktop: true,
  pcBootGreetingEnabled: true,
  minimizeToTray: true,
  autoTrainEnabled: true,
  wakeChimeEnabled: true,
  wakeWordEnabled: true,
  webAppUrl: '',
  lastBootGreetingLine: '',
  lastBootSessionGreeted: '',
  agentPort: 3001,
  autoModelRouting: true,
  manualModelOverride: 'auto',
  defaultProjectsDir: '',
  allowPaidModels: false,
  autoCheckGithubUpdates: true,
  updatedAt: '',
};

function resolveConfined(baseDir: string, relativeName: string): string {
  const resolvedBase = path.resolve(baseDir);
  const resolvedTarget = path.resolve(resolvedBase, relativeName);
  if (
    resolvedTarget !== resolvedBase &&
    !resolvedTarget.startsWith(resolvedBase + path.sep)
  ) {
    throw new Error('Runtime path escapes confinement boundary.');
  }
  return resolvedTarget;
}

function writeJsonAtomic(filePath: string, data: unknown): void {
  const dir = path.dirname(filePath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  const tmpPath = `${filePath}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tmpPath, filePath);
}

function readJsonSafe<T>(filePath: string, fallback: T): T {
  try {
    if (!fs.existsSync(filePath)) return fallback;
    const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    return parsed && typeof parsed === 'object' ? (parsed as T) : fallback;
  } catch {
    return fallback;
  }
}

export class ServerLocalStore {
  readonly runtimeDir: string;
  readonly secretsDir: string;
  readonly backupsDir: string;
  readonly settingsFile: string;
  readonly aliasesFile: string;
  readonly dbFile: string;
  readonly jsonFallbackFile: string;

  private db: any = null;
  private engine: 'sqlite' | 'json_store' = 'json_store';
  private initError: string | null = null;
  private jsonStore: {
    settings: AppSettingsRecord;
    sessions: Array<{ id: string; title: string; createdAt: string; updatedAt: string }>;
    messagesCount: number;
    discordAliases: Array<Record<string, unknown>>;
    trainRecords: TrainRecordEntry[];
  } = {
    settings: { ...DEFAULT_APP_SETTINGS },
    sessions: [],
    messagesCount: 0,
    discordAliases: [],
    trainRecords: [],
  };

  constructor(baseDir: string) {
    this.runtimeDir = resolveConfined(baseDir, 'runtime');
    this.secretsDir = resolveConfined(this.runtimeDir, 'secrets');
    this.backupsDir = resolveConfined(this.runtimeDir, 'backups');
    this.settingsFile = resolveConfined(this.runtimeDir, 'settings.json');
    this.aliasesFile = resolveConfined(this.runtimeDir, 'discord-aliases.json');
    this.dbFile = resolveConfined(this.runtimeDir, 'aria.db');
    this.jsonFallbackFile = resolveConfined(this.runtimeDir, 'aria-db.json');

    for (const dir of [this.runtimeDir, this.secretsDir]) {
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, {
          recursive: true,
          mode: dir === this.secretsDir ? 0o700 : 0o755,
        });
      }
    }

    this.init();
  }

  private init(): void {
    if (sqliteModule && typeof sqliteModule.DatabaseSync === 'function') {
      try {
        this.db = new sqliteModule.DatabaseSync(this.dbFile);
        this.db.exec(`
          PRAGMA journal_mode = WAL;
          CREATE TABLE IF NOT EXISTS app_settings (
            key TEXT PRIMARY KEY,
            value_json TEXT NOT NULL,
            updated_at TEXT NOT NULL
          );
          CREATE TABLE IF NOT EXISTS chat_sessions (
            id TEXT PRIMARY KEY,
            title TEXT NOT NULL,
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL
          );
          CREATE TABLE IF NOT EXISTS chat_messages (
            id TEXT PRIMARY KEY,
            session_id TEXT NOT NULL,
            role TEXT NOT NULL,
            text TEXT NOT NULL,
            timestamp TEXT NOT NULL,
            meta_json TEXT
          );
          CREATE TABLE IF NOT EXISTS discord_aliases (
            alias TEXT PRIMARY KEY,
            user_id TEXT,
            channel_id TEXT,
            guild_id TEXT,
            username TEXT,
            note TEXT,
            source TEXT,
            updated_at TEXT NOT NULL
          );
          CREATE TABLE IF NOT EXISTS train_records (
            id TEXT PRIMARY KEY,
            kind TEXT NOT NULL,
            input_key TEXT NOT NULL,
            target_value TEXT NOT NULL,
            metadata_json TEXT,
            confidence REAL NOT NULL DEFAULT 1,
            hits INTEGER NOT NULL DEFAULT 1,
            verified INTEGER NOT NULL DEFAULT 1,
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL
          );
          CREATE INDEX IF NOT EXISTS idx_train_kind ON train_records(kind, input_key);
        `);
        this.engine = 'sqlite';
      } catch (err) {
        this.db = null;
        this.initError = err instanceof Error ? err.message : String(err);
        this.engine = 'json_store';
      }
    }

    if (!this.db) {
      const existing = readJsonSafe<typeof this.jsonStore | null>(this.jsonFallbackFile, null);
      if (existing) {
        this.jsonStore = {
          settings: { ...DEFAULT_APP_SETTINGS, ...(existing.settings || {}) },
          sessions: Array.isArray(existing.sessions) ? existing.sessions : [],
          messagesCount: Number(existing.messagesCount) || 0,
          discordAliases: Array.isArray(existing.discordAliases) ? existing.discordAliases : [],
          trainRecords: Array.isArray(existing.trainRecords) ? existing.trainRecords : [],
        };
      }
    }

    const fileSettings = readJsonSafe<Partial<AppSettingsRecord> | null>(this.settingsFile, null);
    if (!fileSettings) {
      writeJsonAtomic(this.settingsFile, this.getSettings());
    } else {
      this.updateSettings(fileSettings);
    }
  }

  private persistFallback(): void {
    if (this.db) return;
    writeJsonAtomic(this.jsonFallbackFile, this.jsonStore);
  }

  getSettings(): AppSettingsRecord {
    const fileSettings = readJsonSafe<Partial<AppSettingsRecord>>(this.settingsFile, {});
    if (this.db) {
      try {
        const row = this.db
          .prepare('SELECT value_json FROM app_settings WHERE key = ?')
          .get('profile_settings');
        const dbSettings = row?.value_json ? (JSON.parse(row.value_json) as Partial<AppSettingsRecord>) : {};
        return { ...DEFAULT_APP_SETTINGS, ...dbSettings, ...fileSettings };
      } catch {
        return { ...DEFAULT_APP_SETTINGS, ...fileSettings };
      }
    }
    return { ...DEFAULT_APP_SETTINGS, ...this.jsonStore.settings, ...fileSettings };
  }

  updateSettings(patch: Partial<AppSettingsRecord>): AppSettingsRecord {
    const cur = this.getSettings();
    const now = new Date().toISOString();
    const next: AppSettingsRecord = {
      ...cur,
      userName:
        typeof patch.userName === 'string'
          ? patch.userName.trim().slice(0, 32) || 'Alex'
          : cur.userName,
      voiceTone:
        patch.voiceTone === 'warm_concise' ||
        patch.voiceTone === 'direct_fast' ||
        patch.voiceTone === 'expressive'
          ? patch.voiceTone
          : cur.voiceTone,
      discordAlertStyle:
        patch.discordAlertStyle === 'full_readout' ||
        patch.discordAlertStyle === 'sender_preview' ||
        patch.discordAlertStyle === 'silent_toast'
          ? patch.discordAlertStyle
          : cur.discordAlertStyle,
      profileNotes:
        typeof patch.profileNotes === 'string'
          ? patch.profileNotes.slice(0, 600)
          : cur.profileNotes,
      setupCompleted:
        typeof patch.setupCompleted === 'boolean' ? patch.setupCompleted : cur.setupCompleted,
      autoConnectWeb:
        typeof patch.autoConnectWeb === 'boolean' ? patch.autoConnectWeb : cur.autoConnectWeb,
      autoConnectDesktop:
        typeof patch.autoConnectDesktop === 'boolean'
          ? patch.autoConnectDesktop
          : cur.autoConnectDesktop,
      pcBootGreetingEnabled:
        typeof patch.pcBootGreetingEnabled === 'boolean'
          ? patch.pcBootGreetingEnabled
          : cur.pcBootGreetingEnabled,
      minimizeToTray:
        typeof patch.minimizeToTray === 'boolean' ? patch.minimizeToTray : cur.minimizeToTray,
      autoTrainEnabled:
        typeof patch.autoTrainEnabled === 'boolean'
          ? patch.autoTrainEnabled
          : cur.autoTrainEnabled,
      wakeChimeEnabled:
        typeof patch.wakeChimeEnabled === 'boolean'
          ? patch.wakeChimeEnabled
          : cur.wakeChimeEnabled,
      wakeWordEnabled:
        typeof patch.wakeWordEnabled === 'boolean'
          ? patch.wakeWordEnabled
          : cur.wakeWordEnabled,
      webAppUrl:
        typeof patch.webAppUrl === 'string' && /^https?:\/\//i.test(patch.webAppUrl.trim())
          ? patch.webAppUrl.trim().slice(0, 260)
          : patch.webAppUrl === ''
            ? ''
            : cur.webAppUrl,
      lastBootGreetingLine:
        typeof patch.lastBootGreetingLine === 'string'
          ? patch.lastBootGreetingLine.slice(0, 240)
          : cur.lastBootGreetingLine,
      lastBootSessionGreeted:
        typeof patch.lastBootSessionGreeted === 'string'
          ? patch.lastBootSessionGreeted.slice(0, 80)
          : cur.lastBootSessionGreeted,
      agentPort:
        typeof patch.agentPort === 'number' &&
        Number.isFinite(patch.agentPort) &&
        patch.agentPort >= 1024 &&
        patch.agentPort <= 65535
          ? Math.round(patch.agentPort)
          : cur.agentPort,
      updatedAt: now,
    };

    writeJsonAtomic(this.settingsFile, next);

    if (this.db) {
      this.db
        .prepare(
          `INSERT INTO app_settings (key, value_json, updated_at)
           VALUES (?, ?, ?)
           ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = excluded.updated_at`,
        )
        .run('profile_settings', JSON.stringify(next), now);
    } else {
      this.jsonStore.settings = next;
      this.persistFallback();
    }

    return next;
  }

  syncSessions(
    sessions: Array<{
      id: string;
      title: string;
      createdAt: string;
      updatedAt: string;
      messages?: Array<{ id: string; role: string; text: string; timestamp: string }>;
    }>,
  ): { ok: boolean; count: number } {
    if (!Array.isArray(sessions)) return { ok: false, count: 0 };
    const bounded = sessions.slice(0, 25);

    if (this.db) {
      const upsertSess = this.db.prepare(
        `INSERT INTO chat_sessions (id, title, created_at, updated_at)
         VALUES (?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET title = excluded.title, updated_at = excluded.updated_at`,
      );
      const upsertMsg = this.db.prepare(
        `INSERT INTO chat_messages (id, session_id, role, text, timestamp, meta_json)
         VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET text = excluded.text`,
      );
      for (const s of bounded) {
        if (!s?.id) continue;
        upsertSess.run(
          s.id.slice(0, 80),
          String(s.title || 'Chat').slice(0, 120),
          String(s.createdAt || new Date().toISOString()),
          String(s.updatedAt || new Date().toISOString()),
        );
        for (const m of (s.messages || []).slice(-100)) {
          if (!m?.id) continue;
          upsertMsg.run(
            m.id.slice(0, 80),
            s.id.slice(0, 80),
            String(m.role || 'user').slice(0, 24),
            String(m.text || '').slice(0, 8000),
            String(m.timestamp || new Date().toISOString()),
            '{}',
          );
        }
      }
      return { ok: true, count: bounded.length };
    }

    this.jsonStore.sessions = bounded.map((s) => ({
      id: s.id,
      title: s.title,
      createdAt: s.createdAt,
      updatedAt: s.updatedAt,
    }));
    this.jsonStore.messagesCount = bounded.reduce(
      (acc, s) => acc + (Array.isArray(s.messages) ? s.messages.length : 0),
      0,
    );
    this.persistFallback();
    return { ok: true, count: bounded.length };
  }

  recordTrainSignal(signal: {
    kind: string;
    inputKey: string;
    targetValue: string;
    metadata?: Record<string, unknown>;
    confidence?: number;
    verified?: boolean;
  }): { ok: boolean; skipped?: boolean; record?: TrainRecordEntry; error?: string } {
    const settings = this.getSettings();
    if (!settings.autoTrainEnabled) {
      return { ok: true, skipped: true };
    }

    const kind = String(signal.kind || '').trim() as TrainRecordKind;
    if (!ALLOWED_TRAIN_KINDS.has(kind)) {
      return { ok: false, error: `Unsupported train_db kind: ${kind}` };
    }

    const inputKey = String(signal.inputKey || '').trim().slice(0, 140);
    const targetValue = String(signal.targetValue || '').trim().slice(0, 240);
    if (!inputKey || !targetValue) {
      return { ok: false, error: 'inputKey and targetValue are required.' };
    }

    const confidence =
      typeof signal.confidence === 'number' && Number.isFinite(signal.confidence)
        ? Math.max(0.1, Math.min(1, signal.confidence))
        : 1;
    const verified = signal.verified !== false;
    const metadata =
      signal.metadata && typeof signal.metadata === 'object' ? signal.metadata : {};
    const now = new Date().toISOString();
    const id = `${kind}::${inputKey.toLowerCase()}::${targetValue.toLowerCase()}`.slice(0, 180);

    if (kind === 'discord_alias') {
      const aliasPayload = {
        alias: inputKey.toLowerCase(),
        userId: typeof metadata.userId === 'string' ? metadata.userId : null,
        channelId: typeof metadata.channelId === 'string' ? metadata.channelId : null,
        guildId: typeof metadata.guildId === 'string' ? metadata.guildId : null,
        username: typeof metadata.username === 'string' ? metadata.username : targetValue,
        note: typeof metadata.note === 'string' ? metadata.note : null,
        source: 'train_db',
        updatedAt: now,
      };
      if (this.db) {
        this.db
          .prepare(
            `INSERT INTO discord_aliases (alias, user_id, channel_id, guild_id, username, note, source, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)
             ON CONFLICT(alias) DO UPDATE SET
               user_id = COALESCE(excluded.user_id, discord_aliases.user_id),
               channel_id = COALESCE(excluded.channel_id, discord_aliases.channel_id),
               guild_id = COALESCE(excluded.guild_id, discord_aliases.guild_id),
               username = COALESCE(excluded.username, discord_aliases.username),
               updated_at = excluded.updated_at`,
          )
          .run(
            aliasPayload.alias,
            aliasPayload.userId,
            aliasPayload.channelId,
            aliasPayload.guildId,
            aliasPayload.username,
            aliasPayload.note,
            'train_db',
            now,
          );
      }
      const existingAliases = readJsonSafe<{ version: number; aliases: Array<Record<string, unknown>> }>(
        this.aliasesFile,
        { version: 1, aliases: [] },
      );
      const list = Array.isArray(existingAliases.aliases) ? existingAliases.aliases : [];
      const aIdx = list.findIndex((a) => String(a.alias || '').toLowerCase() === aliasPayload.alias);
      if (aIdx >= 0) list[aIdx] = { ...list[aIdx], ...aliasPayload };
      else list.unshift(aliasPayload);
      writeJsonAtomic(this.aliasesFile, { version: 1, updatedAt: now, aliases: list });
    }

    if (this.db) {
      const existing = this.db.prepare('SELECT id FROM train_records WHERE id = ?').get(id);
      if (existing) {
        this.db
          .prepare(
            `UPDATE train_records
             SET hits = hits + 1, confidence = ?, metadata_json = ?, verified = ?, updated_at = ?
             WHERE id = ?`,
          )
          .run(confidence, JSON.stringify(metadata), verified ? 1 : 0, now, id);
      } else {
        this.db
          .prepare(
            `INSERT INTO train_records (id, kind, input_key, target_value, metadata_json, confidence, hits, verified, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?, ?)`,
          )
          .run(id, kind, inputKey, targetValue, JSON.stringify(metadata), confidence, verified ? 1 : 0, now, now);
      }
      const row = this.db
        .prepare(
          `SELECT id, kind, input_key AS inputKey, target_value AS targetValue, metadata_json AS metadataJson, confidence, hits, verified, created_at AS createdAt, updated_at AS updatedAt
           FROM train_records WHERE id = ?`,
        )
        .get(id);
      return {
        ok: true,
        record: row
          ? {
              ...row,
              metadata: row.metadataJson ? JSON.parse(row.metadataJson) : {},
              verified: Boolean(row.verified),
            }
          : undefined,
      };
    }

    const idx = this.jsonStore.trainRecords.findIndex((r) => r.id === id);
    if (idx >= 0) {
      const prev = this.jsonStore.trainRecords[idx];
      this.jsonStore.trainRecords[idx] = {
        ...prev,
        hits: prev.hits + 1,
        confidence,
        metadata,
        verified,
        updatedAt: now,
      };
    } else {
      this.jsonStore.trainRecords.unshift({
        id,
        kind,
        inputKey,
        targetValue,
        metadata,
        confidence,
        hits: 1,
        verified,
        createdAt: now,
        updatedAt: now,
      });
    }
    this.jsonStore.trainRecords = this.jsonStore.trainRecords.slice(0, 400);
    this.persistFallback();
    return {
      ok: true,
      record: this.jsonStore.trainRecords[idx >= 0 ? idx : 0],
    };
  }

  listTrainRecords(filterKind?: string): TrainRecordEntry[] {
    if (this.db) {
      const rows =
        filterKind && ALLOWED_TRAIN_KINDS.has(filterKind as TrainRecordKind)
          ? this.db
              .prepare(
                `SELECT id, kind, input_key AS inputKey, target_value AS targetValue, metadata_json AS metadataJson, confidence, hits, verified, created_at AS createdAt, updated_at AS updatedAt
                 FROM train_records WHERE kind = ?
                 ORDER BY hits DESC, updated_at DESC LIMIT 200`,
              )
              .all(filterKind)
          : this.db
              .prepare(
                `SELECT id, kind, input_key AS inputKey, target_value AS targetValue, metadata_json AS metadataJson, confidence, hits, verified, created_at AS createdAt, updated_at AS updatedAt
                 FROM train_records
                 ORDER BY hits DESC, updated_at DESC LIMIT 200`,
              )
              .all();

      return rows.map((r: any) => {
        let metadata: Record<string, unknown> = {};
        try {
          metadata = r.metadataJson ? JSON.parse(r.metadataJson) : {};
        } catch {
          metadata = {};
        }
        return {
          id: String(r.id),
          kind: r.kind as TrainRecordKind,
          inputKey: String(r.inputKey),
          targetValue: String(r.targetValue),
          metadata,
          confidence: Number(r.confidence) || 1,
          hits: Number(r.hits) || 1,
          verified: Boolean(r.verified),
          createdAt: String(r.createdAt),
          updatedAt: String(r.updatedAt),
        };
      });
    }

    return filterKind && ALLOWED_TRAIN_KINDS.has(filterKind as TrainRecordKind)
      ? this.jsonStore.trainRecords.filter((r) => r.kind === filterKind)
      : [...this.jsonStore.trainRecords];
  }

  deleteTrainRecord(id: string): boolean {
    const cleanId = String(id || '').trim();
    if (!cleanId) return false;
    if (this.db) {
      this.db.prepare('DELETE FROM train_records WHERE id = ?').run(cleanId);
    } else {
      this.jsonStore.trainRecords = this.jsonStore.trainRecords.filter((r) => r.id !== cleanId);
      this.persistFallback();
    }
    return true;
  }

  resetTrainDb(): { ok: boolean; cleared: boolean } {
    if (this.db) {
      this.db.prepare('DELETE FROM train_records').run();
    } else {
      this.jsonStore.trainRecords = [];
      this.persistFallback();
    }
    return { ok: true, cleared: true };
  }

  resetFullDatabase(options: { backup?: boolean } = {}): {
    ok: boolean;
    backupPath: string | null;
    cleared: string[];
    storage: ReturnType<ServerLocalStore['getStorageHealth']>;
  } {
    const shouldBackup = options.backup !== false;
    const now = new Date().toISOString();
    const stamp = now.replace(/[:.]/g, '-');
    let backupPath: string | null = null;

    if (this.db) {
      try {
        this.db.exec('PRAGMA wal_checkpoint(TRUNCATE);');
      } catch {
        // Best-effort WAL checkpoint
      }
    }

    if (shouldBackup) {
      if (!fs.existsSync(this.backupsDir)) {
        fs.mkdirSync(this.backupsDir, { recursive: true, mode: 0o755 });
      }
      const backupName = `db_backup_${stamp}`;
      const backupFolder = resolveConfined(this.backupsDir, backupName);
      fs.mkdirSync(backupFolder, { recursive: true, mode: 0o755 });

      const copyIfPresent = (srcPath: string, destFilename: string) => {
        try {
          if (fs.existsSync(srcPath) && fs.statSync(srcPath).isFile()) {
            const safeDest = resolveConfined(backupFolder, path.basename(destFilename));
            fs.copyFileSync(srcPath, safeDest);
          }
        } catch {
          // Best-effort file copy
        }
      };

      copyIfPresent(this.dbFile, 'aria.db');
      copyIfPresent(`${this.dbFile}-wal`, 'aria.db-wal');
      copyIfPresent(`${this.dbFile}-shm`, 'aria.db-shm');
      copyIfPresent(this.jsonFallbackFile, 'aria-db.json');
      copyIfPresent(this.aliasesFile, 'discord-aliases.json');
      copyIfPresent(this.settingsFile, 'settings.json');
      backupPath = `./runtime/backups/${backupName}`;
    }

    const cleared: string[] = [];
    let needsSqlTableDeleteFallback = false;

    if (this.db) {
      try {
        this.db.close();
        this.db = null;
        for (const fp of [this.dbFile, `${this.dbFile}-wal`, `${this.dbFile}-shm`]) {
          if (fs.existsSync(fp)) {
            fs.unlinkSync(fp);
          }
        }
        cleared.push('aria.db');
      } catch {
        needsSqlTableDeleteFallback = true;
      }
    }

    try {
      if (fs.existsSync(this.jsonFallbackFile)) {
        fs.unlinkSync(this.jsonFallbackFile);
        cleared.push('aria-db.json');
      }
    } catch {
      // Ignore unlink failure
    }

    const preservedSettings = this.getSettings();
    this.jsonStore = {
      settings: preservedSettings,
      sessions: [],
      messagesCount: 0,
      discordAliases: [],
      trainRecords: [],
    };

    try {
      writeJsonAtomic(this.aliasesFile, { version: 1, updatedAt: now, aliases: [] });
      cleared.push('discord-aliases.json');
    } catch {
      // Ignore alias file reset failure
    }

    if (needsSqlTableDeleteFallback) {
      try {
        if (!this.db && sqliteModule && typeof sqliteModule.DatabaseSync === 'function') {
          this.db = new sqliteModule.DatabaseSync(this.dbFile);
        }
        if (this.db) {
          this.db.exec(`
            DELETE FROM chat_messages;
            DELETE FROM chat_sessions;
            DELETE FROM discord_aliases;
            DELETE FROM train_records;
          `);
          cleared.push('sqlite_tables');
        }
      } catch (err) {
        this.initError = err instanceof Error ? err.message : String(err);
      }
    } else {
      this.init();
      cleared.push('chat_sessions', 'chat_messages', 'discord_aliases', 'train_records');
    }

    return {
      ok: true,
      backupPath,
      cleared,
      storage: this.getStorageHealth(),
    };
  }

  exportTrainDb() {
    return {
      schemaVersion: 1,
      exportedAt: new Date().toISOString(),
      note: 'Sanitized Aria Auto-Train DB export (excludes secrets, cookies, and tokens).',
      records: this.listTrainRecords(),
    };
  }

  getStorageHealth() {
    let counts = {
      sessions: 0,
      messages: 0,
      discordAliases: 0,
      trainRecords: 0,
    };

    if (this.db) {
      counts = {
        sessions: Number(this.db.prepare('SELECT COUNT(*) AS c FROM chat_sessions').get()?.c || 0),
        messages: Number(this.db.prepare('SELECT COUNT(*) AS c FROM chat_messages').get()?.c || 0),
        discordAliases: Number(this.db.prepare('SELECT COUNT(*) AS c FROM discord_aliases').get()?.c || 0),
        trainRecords: Number(this.db.prepare('SELECT COUNT(*) AS c FROM train_records').get()?.c || 0),
      };
    } else {
      counts = {
        sessions: this.jsonStore.sessions.length,
        messages: this.jsonStore.messagesCount,
        discordAliases: this.jsonStore.discordAliases.length,
        trainRecords: this.jsonStore.trainRecords.length,
      };
    }

    return {
      ok: true,
      dbEngine: this.engine,
      initError: this.initError,
      runtimeExcludedFromBundles: true,
      paths: {
        settingsExists: fs.existsSync(this.settingsFile),
        secretsDirExists: fs.existsSync(this.secretsDir),
        aliasesExists: fs.existsSync(this.aliasesFile),
        dbExists: fs.existsSync(this.db ? this.dbFile : this.jsonFallbackFile),
        settingsPath: './runtime/settings.json',
        secretsPath: './runtime/secrets/',
        aliasesPath: './runtime/discord-aliases.json',
        dbPath: this.db ? './runtime/aria.db' : './runtime/aria-db.json',
      },
      counts,
    };
  }
}
