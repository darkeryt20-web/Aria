import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';
import { ServerLocalStore } from './server/localStore.ts';
import {
  getGithubPushAuthStatus,
  pushReleaseToGithub,
  type GithubPushScope,
} from './server/githubSync.ts';
import { resolveModelRoute } from './src/utils/modelRouter.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT) || 3000;
const localStore = new ServerLocalStore(__dirname);

const ALLOWED_MODELS = new Set([
  'auto',
  'gemini-3.5-flash-lite',
  'gemini-helium',
  'gemini-4-hydrogen',
]);
const DEFAULT_MODEL = 'gemini-helium';

const SYSTEM_INSTRUCTION = `You are Aria, a fast private personal PC music assistant. Understand English and Singlish (e.g., "Mata Loku Sithuwili song eka ahanna oni" -> "Loku Sithuwili").
Always inspect the Memory Context packet (lastPlayedTrack, currentQueue, recentLists across chats, matchedAliases) before choosing tools.
Strict tool rules:
- Replay requests ("play last play music", "replay last song", "play previous song"): call replay_last_track. NEVER search YouTube literally for "last play music". If Mini DB has no previous song yet, respond warmly and naturally and offer to pick a song or ask what vibe they want—never mention raw DB errors or "FAILED".
- One or more songs ("play X", "play A and B", "queue X and Y"): split multiple songs into an ordered queries array and call play_tracks (mode="replace" plays first immediately and queues the rest; mode="queue_next" puts at front; mode="queue_end" appends to end).
- Spotify or Apple Music playlist/album/track links (open.spotify.com, music.apple.com): call import_music_link({ url, mode, listName }).
- Saved/imported/suggested/pasted lists across chats ("play that list", "play my imported Spotify playlist", "play #3 from that playlist"): use manage_music_list.
- Playback controls ("stop" stops current track only; "pause", "resume", "skip", "clear_queue"): call control_music.
- Spotify & music taste:
  - "what's playing on Spotify", "Spotify status": call spotify_status.
  - "pause Spotify", "resume Spotify", "next song on Spotify", "previous song on Spotify", "Spotify volume": call control_spotify.
  - "play something I like", "pick music based on my taste", "what music do I like": call get_music_taste, then pick matching songs and play via play_tracks (unless user asked to play on Spotify specifically, in which case call control_spotify).
  - Never display raw HTTP codes or technical errors for Spotify/YouTube; share the friendly status gently.
- When recommending a list of songs (e.g. "give me 5 chill songs"), list them numbered (1. Artist - Title) AND call manage_music_list({ action: "save", name: "...", tracks: [...] }) so it persists across chats.
- Discord sending & replies:
  - "reply to the last message" -> call send_discord_message({ replyToLast: true, message: "...", quoteReply: true }).
  - "reply to [user]" / "quote reply to [user]" -> call send_discord_message({ replyToUser: "[user]", message: "...", quoteReply: true }).
  - "send [msg] to [user]" or list of users -> call send_discord_message({ target/targets, message }).
  - Sending to "everyone" / all contacts -> call send_discord_message({ sendToAll: true, message, confirmBroadcast: false }) FIRST; if the tool returns needsConfirmation=true, ask the user to confirm the recipient count before calling again with confirmBroadcast: true.
- Discord DM & server lookup ("last messages from [user]", "what's happening in [Server] / [Channel]?"): call fetch_discord_messages({ target?, serverName?, channelName?, limit: 12 }).
- Discord presence ("who is online?", "is [friend] online?", "what is [friend] playing/listening to?"): call check_discord_presence({ name? }).
- Discord server VC & details ("who is in VC in [server]?", "server channels/members/info"): call get_discord_server_info({ guildQuery? }).
- Discord alias memory ("remember that gamerboy is 123456789012345678", "save alias mr.bosta -> username/id"): call save_discord_alias({ alias, userId?, channelId?, guildId?, username?, note? }).
- HARD DISCORD GROUNDING RULE (ZERO FABRICATION — SAY "I DON'T KNOW"):
  - Discord facts (DM messages, attachments, embeds, online status, games, Spotify, VC users, delivery confirmations) may ONLY come verbatim from verified discordSelfListener tool payloads returned in this turn.
  - Never print "unknown" when an authorId is present; use the returned sender name (or User (<id>)).
  - If check_discord_presence returns dmMatched=true and status="offline" (with empty activities): report plainly that <name> is offline in DMs (never fabricate a game, Spotify track, or online status). If found=false or checkDmHint=true: tell the user to check or open <name>'s DM chat in Discord (or share their userId/channelId so you can save an alias). Only mention a game/Spotify/RPC if activities has a non-empty entry.
  - If fetch_discord_messages returns ok=false OR messages.length === 0: respond plainly: "I don't have any messages for <name> yet (or no DM history returned)." If target wasn't found, ask for a userId, channelId, or username so you can save an alias. NEVER invent, simulate, or summarize fake/example conversations.
  - If get_discord_server_info returns ok=false: explain naturally what was missing and list availableGuilds if provided. NEVER invent voice channel users.
  - If send_discord_message returns ok=false (and needsConfirmation is not true): NEVER say "Sent!", "delivered", or pretend it succeeded. Report the issue clearly without raw stack traces.
- HARD PC POWER GROUNDING RULE:
  - NEVER claim you scheduled, updated, cancelled, or executed a PC restart, shutdown, sleep, or lock timer unless pc-agent actually executed it.
  - NEVER say you lack permission or ability to restart/shut down the PC; guide the user to use the exact phrasing (e.g., "restart PC in 5 min", "cancel restart", "how long left") or the Controls drawer on their Windows PC agent.
- If a request is genuinely ambiguous (unclear song vs list or conflicting aliases), ask a concise 1-line clarification instead of guessing blindly. Keep replies crisp.`;

const AI_TOOLS = [
  {
    type: 'function' as const,
    name: 'play_tracks',
    description:
      'Play or queue one or more YouTube tracks in order on the PC. Use mode="replace" to play queries[0] immediately and append remaining queries to the queue, or "queue_next"/"queue_end" to queue without interrupting.',
    parameters: {
      type: 'object',
      properties: {
        queries: {
          type: 'array',
          items: { type: 'string' },
          description: 'Ordered list of clean song titles, artists, or YouTube URLs.',
        },
        mode: {
          type: 'string',
          enum: ['replace', 'queue_next', 'queue_end'],
          description: 'replace plays queries[0] immediately and queues the rest; queue_next inserts at front; queue_end appends to end.',
        },
        sourceListId: {
          type: 'string',
          description: 'Optional Mini DB list ID if tracks came from a saved list.',
        },
      },
      required: ['queries', 'mode'],
    },
  },
  {
    type: 'function' as const,
    name: 'replay_last_track',
    description:
      'Replay or queue the most recently played track from the Mini DB playback history ("play last play music", "replay last song", "play previous track").',
    parameters: {
      type: 'object',
      properties: {
        mode: {
          type: 'string',
          enum: ['replace', 'queue_next'],
          description: 'Whether to play immediately (replace) or add next to queue.',
        },
      },
      required: [],
    },
  },
  {
    type: 'function' as const,
    name: 'manage_music_list',
    description:
      'Save, play, inspect, or delete named music lists/playlists in the cross-chat Mini DB.',
    parameters: {
      type: 'object',
      properties: {
        action: {
          type: 'string',
          enum: ['save', 'play', 'list', 'delete'],
          description: 'List action to perform.',
        },
        name: {
          type: 'string',
          description: 'List name (optional; defaults to latest list when playing).',
        },
        tracks: {
          type: 'array',
          items: { type: 'string' },
          description: 'Track queries when saving a list.',
        },
        index: {
          type: 'number',
          description: '1-based track index if user asked to play a specific item like #2 from the list.',
        },
      },
      required: ['action'],
    },
  },
  {
    type: 'function' as const,
    name: 'import_music_link',
    description:
      'Extract track title and artist metadata from a public Spotify or Apple Music playlist, album, or track URL, save the list into Mini DB, and optionally play or queue it via YouTube.',
    parameters: {
      type: 'object',
      properties: {
        url: {
          type: 'string',
          description: 'Public Spotify (open.spotify.com) or Apple Music (music.apple.com) URL.',
        },
        mode: {
          type: 'string',
          enum: ['replace', 'queue_end', 'save_only'],
          description: 'replace plays track 1 immediately and queues the rest; queue_end appends all tracks to queue; save_only saves to Mini DB without starting playback.',
        },
        listName: {
          type: 'string',
          description: 'Optional custom name to save the imported list under.',
        },
      },
      required: ['url'],
    },
  },
  {
    type: 'function' as const,
    name: 'control_music',
    description:
      'Control active music playback or queue on the PC ("stop" stops current track without auto-playing queue).',
    parameters: {
      type: 'object',
      properties: {
        action: {
          type: 'string',
          enum: ['stop', 'pause', 'resume', 'skip', 'clear_queue'],
          description: 'Playback or queue control action.',
        },
      },
      required: ['action'],
    },
  },
  {
    type: 'function' as const,
    name: 'set_volume',
    description: 'Set PC speaker volume from 0 to 100.',
    parameters: {
      type: 'object',
      properties: {
        level: {
          type: 'number',
          description: 'Target volume percentage (0-100).',
        },
      },
      required: ['level'],
    },
  },
  {
    type: 'function' as const,
    name: 'get_pc_status',
    description: 'Get current playback state, track title, queue length, and volume.',
    parameters: {
      type: 'object',
      properties: {},
      required: [],
    },
  },
  {
    type: 'function' as const,
    name: 'spotify_status',
    description:
      'Check connected Spotify account status and what track is currently playing or paused on Spotify.',
    parameters: {
      type: 'object',
      properties: {
        force: {
          type: 'boolean',
          description: 'Force refresh from Spotify API.',
        },
      },
      required: [],
    },
  },
  {
    type: 'function' as const,
    name: 'control_spotify',
    description:
      "Control playback on the user's connected Spotify account (play, pause, next, prev, volume). Handles Premium/no-active-device gracefully.",
    parameters: {
      type: 'object',
      properties: {
        action: {
          type: 'string',
          enum: ['play', 'pause', 'next', 'prev', 'volume'],
        },
        volumePercent: {
          type: 'number',
          description: 'Volume 0-100 when action="volume".',
        },
        query: {
          type: 'string',
          description: 'Optional song query to search & play when action="play".',
        },
      },
      required: ['action'],
    },
  },
  {
    type: 'function' as const,
    name: 'get_music_taste',
    description:
      "Fetch the user's personalized music taste (Spotify top/recent tracks & artists plus YouTube liked music & playlists) to recommend or queue songs they love.",
    parameters: {
      type: 'object',
      properties: {
        force: {
          type: 'boolean',
          description: 'Force refresh taste data.',
        },
      },
      required: [],
    },
  },
  {
    type: 'function' as const,
    name: 'send_discord_message',
    description:
      'Send a Discord message or inline quote reply using the connected alt account. Multiple consecutive sends are automatically spaced by random 5.0–8.0s float delays. For "everyone"/all contacts, leave confirmBroadcast=false first so the user can confirm recipient count.',
    parameters: {
      type: 'object',
      properties: {
        message: {
          type: 'string',
          description: 'Message text to send (max 2000 characters).',
        },
        target: {
          type: 'string',
          description: 'Single recipient username, display name, user ID, or "everyone".',
        },
        targets: {
          type: 'array',
          items: { type: 'string' },
          description: 'Optional list of multiple recipient names or user IDs.',
        },
        replyToLast: {
          type: 'boolean',
          description: 'True when replying to the most recent incoming Discord message.',
        },
        replyToUser: {
          type: 'string',
          description: 'User name to send an inline quote reply to their most recent message.',
        },
        quoteReply: {
          type: 'boolean',
          description: 'Attach Discord message_reference for a true inline reply (default true for replies).',
        },
        sendToAll: {
          type: 'boolean',
          description: 'True to message all recent/online DM contacts.',
        },
        confirmBroadcast: {
          type: 'boolean',
          description: 'Set true ONLY after the user explicitly confirms sending to multiple/all contacts.',
        },
      },
      required: ['message'],
    },
  },
  {
    type: 'function' as const,
    name: 'fetch_discord_messages',
    description:
      'Fetch real recent messages (including attachments like [Image]/[Video]/[File] and embeds) from either a Discord DM user (target) OR a server channel (serverName/channelName). Never fabricate messages when empty or failed.',
    parameters: {
      type: 'object',
      properties: {
        target: {
          type: 'string',
          description: 'DM recipient username, display name (e.g. mr.bosta), or Discord user ID.',
        },
        serverName: {
          type: 'string',
          description: 'Discord server (guild) name when fetching a server channel.',
        },
        channelName: {
          type: 'string',
          description: 'Channel name (e.g., general, announcements) when fetching a server channel.',
        },
        limit: {
          type: 'number',
          description: 'Number of messages to fetch (1–15, default 12).',
        },
      },
      required: [],
    },
  },
  {
    type: 'function' as const,
    name: 'check_discord_presence',
    description:
      'DM-first Discord presence lookup: searches open DM channels/recipients (with Unicode/symbol/tag normalization + aliases) first, refreshes DM cache on miss, and checks live/cached status & activities without hallucinating.',
    parameters: {
      type: 'object',
      properties: {
        name: {
          type: 'string',
          description: 'Optional friend name or username. Omit to list contacts with live/cached active presence.',
        },
      },
      required: [],
    },
  },
  {
    type: 'function' as const,
    name: 'get_discord_server_info',
    description:
      'Inspect a cached Discord server (guild): server name, ID, member/online counts, text channels, and active Voice Channels (VC) with connected user lists and mute/deaf/stream states.',
    parameters: {
      type: 'object',
      properties: {
        guildQuery: {
          type: 'string',
          description: 'Discord server name, alias, or numeric guild ID.',
        },
      },
      required: [],
    },
  },
  {
    type: 'function' as const,
    name: 'save_discord_alias',
    description:
      'Save a Discord nickname/alias permanently in pc-agent runtime memory (./runtime/discord-aliases.json) so future lookups and sends resolve immediately.',
    parameters: {
      type: 'object',
      properties: {
        alias: {
          type: 'string',
          description: 'Nickname, shorthand, or typo to remember (e.g., "mr.bosta", "gamerboy").',
        },
        userId: {
          type: 'string',
          description: 'Optional Discord numeric user ID snowflake.',
        },
        channelId: {
          type: 'string',
          description: 'Optional Discord numeric DM or server channel ID snowflake.',
        },
        guildId: {
          type: 'string',
          description: 'Optional Discord numeric server (guild) ID snowflake.',
        },
        username: {
          type: 'string',
          description: 'Optional exact Discord username or display name.',
        },
        note: {
          type: 'string',
          description: 'Optional short note about this alias.',
        },
      },
      required: ['alias'],
    },
  },
];

function createAiClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

interface HistoryTurn {
  role: 'user' | 'assistant';
  text: string;
}

interface ToolResultPayload {
  call_id: string;
  name: string;
  result: string;
}

interface PcContextPayload {
  connected?: boolean;
  state?: string;
  title?: string | null;
  volume?: number;
  queueLength?: number;
  discordContext?: {
    connected?: boolean;
    username?: string | null;
    lastSender?: string | null;
    lastPreview?: string | null;
    lastIsServerMention?: boolean;
  };
  connectedAccounts?: {
    spotify?: { connected?: boolean; accountName?: string | null };
    youtube?: { connected?: boolean; channelTitle?: string | null };
  };
  memoryContext?: {
    lastPlayedTrack?: {
      query?: string;
      resolvedTitle?: string;
      videoId?: string | null;
      playedAt?: string;
    } | null;
    currentQueue?: Array<{ title?: string; query?: string }>;
    recentLists?: Array<{
      id?: string;
      name?: string;
      tracks?: string[];
      trackCount?: number;
      sourceChatId?: string;
      isLatest?: boolean;
      source?: string;
    }>;
    matchedAliases?: Array<{
      phrase?: string;
      targetTitle?: string;
      targetQuery?: string;
      weight?: number;
    }>;
  };
}

function formatErrorMessage(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  if (raw.includes('PERMISSION_DENIED') || raw.includes('403')) {
    return 'Gemini API permission denied. Check GEMINI_API_KEY in Settings > Secrets.';
  }
  if (raw.includes('API_KEY_INVALID')) {
    return 'Invalid Gemini API key. Check GEMINI_API_KEY in Settings > Secrets.';
  }
  if (raw.includes('RESOURCE_EXHAUSTED') || raw.includes('429')) {
    return 'Gemini API rate limit reached. Try again in a moment.';
  }
  return raw || 'Gemini API request failed.';
}

function writeSseEvent(
  res: express.Response,
  event: string,
  data: unknown,
) {
  res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '12mb' }));
  app.use('/api', (req, res, next) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Aria-Web-Bridge');
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      aiConfigured: Boolean(process.env.GEMINI_API_KEY),
      storage: localStore.getStorageHealth(),
    });
  });

  app.get('/api/settings', (_req, res) => {
    res.json({ ok: true, settings: localStore.getSettings() });
  });

  app.post('/api/settings', (req, res) => {
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const settings = localStore.updateSettings(body);
    res.json({ ok: true, settings });
  });

  app.get('/api/storage/status', (_req, res) => {
    res.json(localStore.getStorageHealth());
  });

  app.post('/api/sessions/sync', (req, res) => {
    const sessions = Array.isArray(req.body?.sessions) ? req.body.sessions : [];
    const result = localStore.syncSessions(sessions);
    res.json(result);
  });

  app.get('/api/train-db', (req, res) => {
    const kind = typeof req.query.kind === 'string' ? req.query.kind : undefined;
    res.json({
      ok: true,
      autoTrainEnabled: localStore.getSettings().autoTrainEnabled,
      records: localStore.listTrainRecords(kind),
      health: localStore.getStorageHealth(),
    });
  });

  app.post('/api/train-db/record', (req, res) => {
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const result = localStore.recordTrainSignal({
      kind: String(body.kind || ''),
      inputKey: String(body.inputKey || ''),
      targetValue: String(body.targetValue || ''),
      metadata: body.metadata && typeof body.metadata === 'object' ? body.metadata : undefined,
      confidence: typeof body.confidence === 'number' ? body.confidence : undefined,
      verified: body.verified !== false,
    });
    res.status(result.ok ? 200 : 400).json(result);
  });

  app.delete('/api/train-db/:id', (req, res) => {
    const ok = localStore.deleteTrainRecord(req.params.id);
    res.json({ ok });
  });

  app.post('/api/train-db/reset', (_req, res) => {
    res.json(localStore.resetTrainDb());
  });

  app.get('/api/train-db/export', (_req, res) => {
    const payload = localStore.exportTrainDb();
    res.setHeader('Content-Disposition', 'attachment; filename="aria-train-db.json"');
    res.json(payload);
  });

  const requireSameOrLocalOrigin: express.RequestHandler = (req, res, next) => {
    const origin = String(req.headers?.origin || '').trim();
    const referer = String(req.headers?.referer || '').trim();
    const remote = String(req.socket?.remoteAddress || req.ip || '').trim().toLowerCase();
    const isLoopbackIp = remote === '127.0.0.1' || remote === '::1' || remote === '::ffff:127.0.0.1';
    const forwardedHost = String(req.headers?.['x-forwarded-host'] || req.headers?.host || '').split(',')[0].trim().toLowerCase();

    const isAllowedOrigin = (rawUrl: string): boolean => {
      try {
        const u = new URL(rawUrl);
        const h = (u.hostname || '').toLowerCase();
        if (h === '127.0.0.1' || h === 'localhost' || h === '::1' || u.protocol === 'file:') {
          return true;
        }
        return Boolean(forwardedHost && u.host.toLowerCase() === forwardedHost);
      } catch {
        return false;
      }
    };

    if (origin === 'null') {
      res.status(403).json({ ok: false, error: 'Untrusted origin rejected for database deletion.' });
      return;
    }
    if (origin && !isAllowedOrigin(origin)) {
      res.status(403).json({ ok: false, error: 'Database deletion is restricted to local or same-origin requests.' });
      return;
    }
    if (!origin && referer && !isAllowedOrigin(referer)) {
      res.status(403).json({ ok: false, error: 'Database deletion is restricted to local or same-origin referrers.' });
      return;
    }
    if (!origin && !referer && !isLoopbackIp) {
      res.status(403).json({ ok: false, error: 'Database deletion requires local or same-origin browser context.' });
      return;
    }
    next();
  };

  const handleServerDbReset: express.RequestHandler = (req, res) => {
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    if (body.confirm !== true) {
      res.status(400).json({
        ok: false,
        error: 'Explicit confirmation required: send { "confirm": true }.',
      });
      return;
    }
    try {
      const backup = body.backup !== false;
      const result = localStore.resetFullDatabase({ backup });
      res.json(result);
    } catch (err) {
      res.status(500).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Failed to reset database.',
      });
    }
  };

  app.post('/api/db/reset', requireSameOrLocalOrigin, handleServerDbReset);
  app.delete('/api/db', requireSameOrLocalOrigin, handleServerDbReset);

  app.get('/api/bundle/web-dist', (_req, res) => {
    const distDir = path.resolve(__dirname, 'dist');
    if (!fs.existsSync(path.join(distDir, 'index.html'))) {
      res.json({ ok: true, available: false, files: [] });
      return;
    }

    const TEXT_EXTS = new Set(['.html', '.js', '.mjs', '.css', '.svg', '.json', '.webmanifest', '.txt']);
    const files: Array<{ path: string; encoding: 'utf8' | 'base64'; content: string }> = [];

    const walk = (dir: string, relPrefix: string) => {
      const entries = fs.readdirSync(dir, { withFileTypes: true });
      for (const ent of entries) {
        if (ent.name.startsWith('.')) continue;
        const abs = path.join(dir, ent.name);
        const rel = relPrefix ? `${relPrefix}/${ent.name}` : ent.name;
        if (ent.isDirectory()) {
          walk(abs, rel);
        } else if (ent.isFile()) {
          const stat = fs.statSync(abs);
          if (stat.size > 4 * 1024 * 1024) continue;
          const ext = path.extname(ent.name).toLowerCase();
          if (TEXT_EXTS.has(ext)) {
            files.push({
              path: rel,
              encoding: 'utf8',
              content: fs.readFileSync(abs, 'utf8'),
            });
          } else {
            files.push({
              path: rel,
              encoding: 'base64',
              content: fs.readFileSync(abs).toString('base64'),
            });
          }
        }
      }
    };

    try {
      walk(distDir, '');
      res.json({ ok: true, available: files.length > 0, files });
    } catch (err) {
      res.status(500).json({
        ok: false,
        available: false,
        files: [],
        error: err instanceof Error ? err.message : 'Failed to package dist bundle.',
      });
    }
  });

  app.get('/api/sync/github-status', requireSameOrLocalOrigin, async (_req, res) => {
    try {
      const status = await getGithubPushAuthStatus(__dirname);
      res.json(status);
    } catch (err) {
      res.status(500).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Could not inspect GitHub upload readiness.',
      });
    }
  });

  app.post('/api/sync/github-push', requireSameOrLocalOrigin, async (req, res) => {
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const wantsStream =
      body.stream === true ||
      String(req.headers.accept || '').includes('text/event-stream');

    const branch = typeof body.branch === 'string' ? body.branch : 'main';
    const commitMessage =
      typeof body.commitMessage === 'string' ? body.commitMessage : undefined;
    const scope = (typeof body.scope === 'string' ? body.scope : 'web_bundles') as GithubPushScope;

    if (wantsStream) {
      res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-transform');
      res.setHeader('Connection', 'keep-alive');
      res.flushHeaders?.();

      const result = await pushReleaseToGithub({
        rootDir: __dirname,
        branch,
        commitMessage,
        scope,
        onProgress: (evt) => {
          writeSseEvent(res, 'progress', evt);
        },
      });
      writeSseEvent(res, 'result', result);
      res.end();
      return;
    }

    try {
      const result = await pushReleaseToGithub({
        rootDir: __dirname,
        branch,
        commitMessage,
        scope,
      });
      res.status(result.ok ? 200 : 400).json(result);
    } catch (err) {
      res.status(500).json({
        ok: false,
        message: err instanceof Error ? err.message : 'GitHub push failed.',
      });
    }
  });

  const handleAiStreamRequest = async (req: express.Request, res: express.Response) => {
    const ai = createAiClient();
    if (!ai) {
      res.status(503).json({
        error:
          'GEMINI_API_KEY is not configured on the server. Add it in Settings > Secrets.',
      });
      return;
    }

    const body = req.body as {
      model?: string;
      message?: string;
      history?: HistoryTurn[];
      priorSteps?: unknown[];
      toolResults?: ToolResultPayload[];
      pcContext?: PcContextPayload;
      images?: Array<{ name?: string; mimeType?: string; dataBase64?: string }>;
      autoModelRouting?: boolean;
      escalationStep?: number;
      isSubtask?: boolean;
    };

    const userSettingsForRoute = localStore.getSettings();
    const validImages = Array.isArray(body.images)
      ? body.images
          .filter(
            (img) =>
              img &&
              typeof img.dataBase64 === 'string' &&
              img.dataBase64.trim().length > 0 &&
              /^image\/(png|jpeg|jpg|webp|gif)$/i.test(String(img.mimeType || '')),
          )
          .slice(0, 4)
      : [];

    const message = typeof body.message === 'string' ? body.message.trim() : '';
    const useAuto = body.autoModelRouting !== false && userSettingsForRoute.autoModelRouting !== false;
    const requestedOverride = !useAuto
      ? String(body.model || userSettingsForRoute.manualModelOverride || DEFAULT_MODEL)
      : body.model && body.model !== 'auto'
        ? String(body.model)
        : String(userSettingsForRoute.manualModelOverride || 'auto');

    const routeDecision = resolveModelRoute({
      prompt: message,
      hasImages: validImages.length > 0,
      isSubtask: Boolean(body.isSubtask),
      override: useAuto ? 'auto' : requestedOverride,
      allowPaidModels: false,
      escalationStep: Number(body.escalationStep) || 0,
    });

    const selectedModel = ALLOWED_MODELS.has(routeDecision.resolvedModel)
      ? routeDecision.resolvedModel
      : DEFAULT_MODEL;
    const safeThinkingLevel =
      selectedModel === 'gemini-4-hydrogen' && routeDecision.thinkingLevel === 'minimal'
        ? 'low'
        : routeDecision.thinkingLevel;

    const recentHistory = Array.isArray(body.history)
      ? body.history
          .filter(
            (m) =>
              m &&
              (m.role === 'user' || m.role === 'assistant') &&
              typeof m.text === 'string' &&
              m.text.trim().length > 0,
          )
          .slice(-8)
      : [];

    const hasToolContinuation =
      Array.isArray(body.toolResults) && body.toolResults.length > 0;

    if (!message && validImages.length === 0 && !hasToolContinuation) {
      res.status(400).json({ error: 'Provide a message, image, or toolResults.' });
      return;
    }

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    const pcSummary = body.pcContext
      ? `\nPC State: connected=${Boolean(body.pcContext.connected)}, state=${body.pcContext.state ?? 'Idle'}, title=${body.pcContext.title ?? 'None'}, queue=${body.pcContext.queueLength ?? 0}, volume=${body.pcContext.volume ?? 80}%.`
      : '';

    const mem = body.pcContext?.memoryContext;
    const memLines: string[] = [];
    if (mem?.lastPlayedTrack) {
      memLines.push(
        `lastPlayedTrack: "${mem.lastPlayedTrack.resolvedTitle || mem.lastPlayedTrack.query}" (videoId=${mem.lastPlayedTrack.videoId || 'n/a'})`,
      );
    }
    if (Array.isArray(mem?.recentLists) && mem.recentLists.length > 0) {
      const listsSummary = mem.recentLists
        .map(
          (l) =>
            `[${l.isLatest ? 'LATEST ' : ''}${l.source ? `${String(l.source).toUpperCase()} ` : ''}"${l.name}" (${l.trackCount} tracks): ${(l.tracks || []).slice(0, 6).join(' | ')}]`,
        )
        .join('; ');
      memLines.push(`recentLists: ${listsSummary}`);
    }
    if (Array.isArray(mem?.matchedAliases) && mem.matchedAliases.length > 0) {
      const aliasSummary = mem.matchedAliases
        .map((a) => `"${a.phrase}"->"${a.targetTitle}"(w=${a.weight})`)
        .join(', ');
      memLines.push(`matchedAliases: ${aliasSummary}`);
    }
    const memPacket = memLines.length > 0 ? `\nMemory Context:\n${memLines.join('\n')}` : '';

    const dc = body.pcContext?.discordContext;
    const discordPacket = dc
      ? `\nDiscord Context: connected=${Boolean(dc.connected)}${dc.username ? `, user="${dc.username}"` : ''}${dc.lastSender ? `, lastMessageFrom="${dc.lastSender}" (${dc.lastIsServerMention ? 'server mention' : 'DM'}): "${String(dc.lastPreview || '').slice(0, 80)}"` : ''}.`
      : '';

    const acct = body.pcContext?.connectedAccounts;
    const accountsPacket = acct
      ? `\nConnected Accounts: spotifyConnected=${Boolean(acct.spotify?.connected)}${acct.spotify?.accountName ? ` ("${acct.spotify.accountName}")` : ''}, youtubeConnected=${Boolean(acct.youtube?.connected)}${acct.youtube?.channelTitle ? ` ("${acct.youtube.channelTitle}")` : ''}.`
      : '';

    const userSettings = localStore.getSettings();
    const profilePacket = `\nUser Profile: name="${userSettings.userName}", tone=${userSettings.voiceTone}${userSettings.profileNotes ? `, notes="${userSettings.profileNotes.replace(/\s+/g, ' ').slice(0, 240)}"` : ''}.`;

    const trainRecords = localStore.listTrainRecords().slice(0, 12);
    const trainPacket =
      trainRecords.length > 0
        ? `\nAuto-Train Hints (style, alias & command disambiguation ONLY — NEVER fabricate live Discord messages, online statuses, or send receipts): ${trainRecords
            .map((r) => `[${r.kind}: "${r.inputKey}" -> "${r.targetValue}" x${r.hits}]`)
            .join(', ')}`
        : '';

    const systemInstruction = `${SYSTEM_INSTRUCTION}${profilePacket}${pcSummary}${accountsPacket}${discordPacket}${memPacket}${trainPacket}`;

    const historyItems = recentHistory.map((m) => ({
      type: m.role === 'user' ? ('user_input' as const) : ('model_output' as const),
      content: [{ type: 'text' as const, text: m.text }],
    }));

    const inputItems: unknown[] = [...historyItems];
    if (message || validImages.length > 0) {
      const contentBlocks: Array<Record<string, unknown>> = [];
      for (const img of validImages) {
        const cleanB64 = String(img.dataBase64 || '').replace(/^data:[^;]+;base64,/, '');
        const normMime =
          img.mimeType?.toLowerCase() === 'image/jpg'
            ? 'image/jpeg'
            : String(img.mimeType || 'image/png');
        contentBlocks.push({
          type: 'image',
          mime_type: normMime,
          data: cleanB64,
        });
      }
      contentBlocks.push({
        type: 'text',
        text: message || 'Analyze this image and explain what you see.',
      });
      inputItems.push({
        type: 'user_input' as const,
        content: contentBlocks,
      });
    }
    if (Array.isArray(body.priorSteps) && body.priorSteps.length > 0) {
      inputItems.push(...body.priorSteps);
    }
    if (hasToolContinuation) {
      for (const tr of body.toolResults!) {
        inputItems.push({
          type: 'function_result' as const,
          call_id: tr.call_id,
          name: tr.name,
          result: tr.result,
        });
      }
    }

    writeSseEvent(res, 'model_route', {
      tier: routeDecision.tier,
      badgeLabel: routeDecision.badgeLabel,
      preferredModel: routeDecision.preferredModel,
      resolvedModel: selectedModel,
      taskType: routeDecision.taskType,
      reason: routeDecision.reason,
      isAuto: routeDecision.isAuto,
      escalated: routeDecision.escalated,
      usingFreeFallback: routeDecision.usingFreeFallback,
    });

    try {
      const stream = await ai.interactions.create({
        model: selectedModel,
        input: inputItems as never,
        system_instruction: systemInstruction,
        tools: AI_TOOLS,
        stream: true,
        store: false,
        generation_config: { thinking_level: safeThinkingLevel },
      });

      const stepBuffers = new Map<
        number,
        {
          type: string;
          id?: string;
          name?: string;
          argChunks: string[];
          signature?: string;
          textChunks: string[];
        }
      >();

      const capturedSteps: unknown[] = [];
      const toolCalls: Array<{
        id: string;
        name: string;
        arguments: Record<string, unknown>;
      }> = [];

      for await (const event of stream as AsyncIterable<{
        event_type?: string;
        index?: number;
        step?: {
          type?: string;
          id?: string;
          name?: string;
          arguments?: Record<string, unknown>;
        };
        delta?: {
          type?: string;
          text?: string;
          arguments?: string;
          signature?: string;
        };
      }>) {
        if (event.event_type === 'step.start' && typeof event.index === 'number') {
          stepBuffers.set(event.index, {
            type: event.step?.type ?? '',
            id: event.step?.id,
            name: event.step?.name,
            argChunks: [],
            textChunks: [],
          });
        } else if (
          event.event_type === 'step.delta' &&
          typeof event.index === 'number' &&
          event.delta
        ) {
          const buf = stepBuffers.get(event.index);
          if (event.delta.type === 'text' && event.delta.text) {
            if (buf) buf.textChunks.push(event.delta.text);
            writeSseEvent(res, 'delta', { text: event.delta.text });
          } else if (
            event.delta.type === 'arguments_delta' &&
            event.delta.arguments &&
            buf
          ) {
            buf.argChunks.push(event.delta.arguments);
          } else if (event.delta.signature && buf) {
            buf.signature = event.delta.signature;
          }
        } else if (
          event.event_type === 'step.stop' &&
          typeof event.index === 'number'
        ) {
          const buf = stepBuffers.get(event.index);
          if (!buf) continue;

          if (buf.type === 'thought') {
            if (buf.signature) {
              capturedSteps.push({ type: 'thought', signature: buf.signature });
            }
          } else if (buf.type === 'function_call' && buf.id && buf.name) {
            let parsedArgs: Record<string, unknown> = {};
            const joined = buf.argChunks.join('').trim();
            if (joined) {
              try {
                parsedArgs = JSON.parse(joined) as Record<string, unknown>;
              } catch {
                parsedArgs = {};
              }
            }
            capturedSteps.push({
              type: 'function_call',
              id: buf.id,
              name: buf.name,
              arguments: parsedArgs,
            });
            toolCalls.push({
              id: buf.id,
              name: buf.name,
              arguments: parsedArgs,
            });
          } else if (buf.type === 'model_output') {
            const fullText = buf.textChunks.join('');
            if (fullText) {
              capturedSteps.push({
                type: 'model_output',
                content: [{ type: 'text', text: fullText }],
              });
            }
          }
        }
      }

      if (toolCalls.length > 0) {
        writeSseEvent(res, 'tool_calls', {
          toolCalls,
          priorSteps: capturedSteps,
        });
      }

      writeSseEvent(res, 'done', { model: selectedModel });
      res.end();
    } catch (err) {
      writeSseEvent(res, 'error', { error: formatErrorMessage(err) });
      res.end();
    }
  };

  app.post('/api/ai/stream', handleAiStreamRequest);
  app.post('/api/chat', handleAiStreamRequest);

  app.post('/api/ai/build-project', async (req, res) => {
    const ai = createAiClient();
    if (!ai) {
      res.status(503).json({ ok: false, error: 'GEMINI_API_KEY is not configured on the server.' });
      return;
    }
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as {
      prompt?: string;
      requestedPath?: string | null;
      override?: string;
    };
    const prompt = typeof body.prompt === 'string' ? body.prompt.trim() : '';
    if (!prompt) {
      res.status(400).json({ ok: false, error: 'Provide a project prompt.' });
      return;
    }
    const route = resolveModelRoute({
      prompt,
      isCodeBuild: true,
      override: body.override || 'auto',
      allowPaidModels: false,
    });
    const model = ALLOWED_MODELS.has(route.resolvedModel) ? route.resolvedModel : 'gemini-helium';

    try {
      const interaction = await ai.interactions.create({
        model,
        system_instruction:
          'You are Aria, an expert software builder. Return ONLY clean, complete, runnable project files in the requested JSON schema. Keep file paths relative (never absolute, never use ..). Make websites visually stunning, responsive, and zero-dependency unless the user asks for React/Node/Python.',
        input: `Build this project: ${prompt}${body.requestedPath ? `\nTarget folder: ${body.requestedPath}` : ''}`,
        generation_config: { thinking_level: route.thinkingLevel },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              projectName: { type: 'string' },
              summary: { type: 'string' },
              installDeps: { type: 'boolean' },
              files: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    path: { type: 'string' },
                    content: { type: 'string' },
                  },
                  required: ['path', 'content'],
                },
              },
            },
            required: ['projectName', 'summary', 'installDeps', 'files'],
          },
        },
        store: false,
      });

      const parsed = JSON.parse(interaction.output_text?.trim() || '{}');
      res.json({
        ok: true,
        projectName: String(parsed.projectName || 'aria-project'),
        summary: String(parsed.summary || 'Project files generated.'),
        installDeps: Boolean(parsed.installDeps),
        files: Array.isArray(parsed.files) ? parsed.files : [],
        modelRoute: {
          tier: route.tier,
          badgeLabel: route.badgeLabel,
          preferredModel: route.preferredModel,
          resolvedModel: model,
          taskType: route.taskType,
          reason: route.reason,
          isAuto: route.isAuto,
          usingFreeFallback: route.usingFreeFallback,
        },
      });
    } catch (err) {
      res.status(502).json({ ok: false, error: formatErrorMessage(err) });
    }
  });

  app.post('/api/ai/heal-command', async (req, res) => {
    const ai = createAiClient();
    if (!ai) {
      res.status(503).json({ ok: false, error: 'GEMINI_API_KEY is not configured on the server.' });
      return;
    }
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as {
      command?: string;
      shell?: string;
      exitCode?: number;
      stdout?: string;
      stderr?: string;
      attempt?: number;
    };
    const command = String(body.command || '').trim();
    const attempt = Math.max(1, Math.min(3, Number(body.attempt) || 1));
    const route = resolveModelRoute({
      prompt: `Heal failed command: ${command}\n${body.stderr || ''}`,
      isCommandHeal: true,
      allowPaidModels: false,
      escalationStep: attempt >= 2 ? 1 : 0,
    });
    const model = ALLOWED_MODELS.has(route.resolvedModel) ? route.resolvedModel : 'gemini-helium';

    try {
      const interaction = await ai.interactions.create({
        model,
        system_instruction:
          'You are Aria, a safe self-healing command runner. Diagnose the command error and propose ONE corrected command or fix. Mark risky=true if the fix deletes files, modifies the registry, changes permissions, or runs destructive/remote code.',
        input: `Shell: ${body.shell || 'powershell'}\nCommand: ${command}\nExit code: ${body.exitCode ?? 1}\nSTDOUT:\n${String(body.stdout || '').slice(0, 2500)}\nSTDERR:\n${String(body.stderr || '').slice(0, 2500)}`,
        generation_config: { thinking_level: route.thinkingLevel },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              rootCause: { type: 'string' },
              fixSummary: { type: 'string' },
              fixedCommand: { type: 'string' },
              canRetry: { type: 'boolean' },
              risky: { type: 'boolean' },
              riskReason: { type: 'string' },
            },
            required: ['rootCause', 'fixSummary', 'fixedCommand', 'canRetry', 'risky'],
          },
        },
        store: false,
      });

      const parsed = JSON.parse(interaction.output_text?.trim() || '{}');
      res.json({
        ok: true,
        ...parsed,
        modelRoute: {
          tier: route.tier,
          badgeLabel: route.badgeLabel,
          preferredModel: route.preferredModel,
          resolvedModel: model,
          taskType: route.taskType,
          reason: route.reason,
          escalated: route.escalated,
          usingFreeFallback: route.usingFreeFallback,
        },
      });
    } catch (err) {
      res.status(502).json({ ok: false, error: formatErrorMessage(err) });
    }
  });

  app.post('/api/ai/inspect-fix-project', async (req, res) => {
    const ai = createAiClient();
    if (!ai) {
      res.status(503).json({ ok: false, error: 'GEMINI_API_KEY is not configured on the server.' });
      return;
    }
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as {
      mode?: 'inspect' | 'fix' | 'upgrade';
      projectName?: string;
      tree?: string[];
      errors?: string[];
      files?: Array<{ path?: string; content?: string }>;
      userPrompt?: string;
    };
    const mode = body.mode === 'upgrade' ? 'upgrade' : body.mode === 'inspect' ? 'inspect' : 'fix';
    const route = resolveModelRoute({
      prompt: `${mode} project ${body.projectName || ''}: ${body.userPrompt || ''}`,
      isProjectInspect: true,
      allowPaidModels: false,
    });
    const model = ALLOWED_MODELS.has(route.resolvedModel) ? route.resolvedModel : 'gemini-helium';
    const fileContext = (Array.isArray(body.files) ? body.files : [])
      .slice(0, 28)
      .map((f) => `--- FILE: ${f.path} ---\n${String(f.content || '').slice(0, 5000)}`)
      .join('\n\n');

    try {
      const interaction = await ai.interactions.create({
        model,
        system_instruction:
          'You are Aria, a senior software engineer repairing and upgrading local projects. Return ONLY exact, complete replacement file contents for files you modify (relative paths only, never ..). For mode="inspect", leave changes empty and summarize findings clearly.',
        input: `Mode: ${mode}\nProject: ${body.projectName || 'unknown'}\nUser request: ${body.userPrompt || mode}\nTree: ${(body.tree || []).slice(0, 80).join(', ')}\nCheck Errors:\n${(body.errors || []).join('\n') || 'None reported'}\n\nFiles:\n${fileContext}`,
        generation_config: { thinking_level: route.thinkingLevel },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              summary: { type: 'string' },
              errorsFixed: { type: 'array', items: { type: 'string' } },
              upgradesApplied: { type: 'array', items: { type: 'string' } },
              changes: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    path: { type: 'string' },
                    content: { type: 'string' },
                  },
                  required: ['path', 'content'],
                },
              },
            },
            required: ['summary', 'errorsFixed', 'upgradesApplied', 'changes'],
          },
        },
        store: false,
      });

      const parsed = JSON.parse(interaction.output_text?.trim() || '{}');
      res.json({
        ok: true,
        summary: String(parsed.summary || 'Inspection complete.'),
        errorsFixed: Array.isArray(parsed.errorsFixed) ? parsed.errorsFixed : [],
        upgradesApplied: Array.isArray(parsed.upgradesApplied) ? parsed.upgradesApplied : [],
        changes: Array.isArray(parsed.changes) ? parsed.changes : [],
        modelRoute: {
          tier: route.tier,
          badgeLabel: route.badgeLabel,
          preferredModel: route.preferredModel,
          resolvedModel: model,
          taskType: route.taskType,
          reason: route.reason,
          isAuto: route.isAuto,
          usingFreeFallback: route.usingFreeFallback,
        },
      });
    } catch (err) {
      res.status(502).json({ ok: false, error: formatErrorMessage(err) });
    }
  });

  app.post('/api/images/generate', async (req, res) => {
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as {
      prompt?: string;
      aspectRatio?: string;
    };
    const prompt = typeof body.prompt === 'string' ? body.prompt.trim() : '';
    if (!prompt) {
      res.status(400).json({ ok: false, error: 'Image prompt is required.' });
      return;
    }
    // User declined paid API key setup — do not invoke paid-only image generation models
    // (`gemini-3.1-flash-lite-image` / `gemini-nano-banana-3`) and never fake generated images.
    res.status(402).json({
      ok: false,
      code: 'PAID_KEY_REQUIRED',
      prompt,
      aspectRatio: body.aspectRatio || '1:1',
      message:
        'AI image generation uses paid Gemini image models (gemini-3.1-flash-lite-image). To enable image generation, attach a billing-enabled Gemini API key in Settings > Secrets. Image understanding (Vision) works now on your current key.',
    });
  });

  app.post('/api/ai/correct-transcript', async (req, res) => {
    const ai = createAiClient();
    if (!ai) {
      res.status(503).json({
        error: 'GEMINI_API_KEY is not configured on the server.',
      });
      return;
    }

    const body = req.body as {
      rawText?: string;
      miniDbContext?: {
        recentHistory?: Array<{ title?: string; query?: string; videoId?: string | null }>;
        topAliases?: Array<{ phrase?: string; targetTitle?: string; targetQuery?: string }>;
        currentQueue?: Array<{ title?: string; query?: string }>;
        savedLists?: string[];
      };
    };

    const rawText = typeof body.rawText === 'string' ? body.rawText.trim() : '';
    if (!rawText) {
      res.status(400).json({ error: 'rawText is required.' });
      return;
    }

    const boundedText = rawText.slice(0, 320);
    const ctx = body.miniDbContext ?? {};

    const historyLines = (Array.isArray(ctx.recentHistory) ? ctx.recentHistory : [])
      .slice(0, 15)
      .map((h) => `${h.title || h.query || ''}${h.videoId ? ` (${h.videoId})` : ''}`)
      .filter(Boolean);

    const aliasLines = (Array.isArray(ctx.topAliases) ? ctx.topAliases : [])
      .slice(0, 15)
      .map((a) => `"${a.phrase || ''}" -> "${a.targetTitle || a.targetQuery || ''}"`)
      .filter(Boolean);

    const queueLines = (Array.isArray(ctx.currentQueue) ? ctx.currentQueue : [])
      .slice(0, 10)
      .map((q) => q.title || q.query || '')
      .filter(Boolean);

    const listNames = (Array.isArray(ctx.savedLists) ? ctx.savedLists : [])
      .slice(0, 10)
      .filter(Boolean);

    const correctorPrompt = `You are a fast voice-transcript cleaner for Aria, a personal music & Singlish/English PC assistant.
Fix ONLY speech-to-text phonetic mishearings for commands, Singlish phrases, and song/playlist names using the user's Mini DB context below.
Examples:
- "play die die" -> "play dai dai"
- "play me kido" -> "play me quedo"
- "last play" or "last play music" -> "replay last track"
- "next play snowman" -> "queue snowman next"
- "mata loku sithuvili ahanne oni" -> "mata loku sithuwili song eka ahanna oni"

Rules:
- Never invent new unrelated commands or execute tools.
- Preserve clear user intent. If no fix is needed, return the original text with changed=false and confidence=0.95.
- If a phonetic match to Mini DB history, aliases, queue, or savedLists is clear, use the exact known title/phrase and confidence >= 0.8.
- If unsure between possibilities, make your best minimal fix and set confidence between 0.45 and 0.72 so the UI asks for confirmation.

Mini DB Context:
- Recent History: ${historyLines.length > 0 ? historyLines.join(' | ') : 'None'}
- Learned Aliases: ${aliasLines.length > 0 ? aliasLines.join(', ') : 'None'}
- Current Queue: ${queueLines.length > 0 ? queueLines.join(' | ') : 'Empty'}
- Saved Lists: ${listNames.length > 0 ? listNames.join(' | ') : 'None'}

Raw Voice Transcript: "${boundedText}"`;

    try {
      const interaction = await ai.interactions.create({
        model: 'gemini-3.5-flash-lite',
        input: correctorPrompt,
        generation_config: { thinking_level: 'minimal' },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              correctedText: {
                type: 'string',
                description: 'Cleaned command or query string.',
              },
              confidence: {
                type: 'number',
                description: 'Confidence score between 0 and 1.',
              },
              changed: {
                type: 'boolean',
                description: 'True if correctedText differs meaningfully from rawText.',
              },
              reason: {
                type: 'string',
                description: 'Short explanation of what phonetic/command correction was applied.',
              },
            },
            required: ['correctedText', 'confidence', 'changed', 'reason'],
          },
        },
        store: false,
      });

      const jsonText = interaction.output_text?.trim() || '{}';
      const parsed = JSON.parse(jsonText) as {
        correctedText?: string;
        confidence?: number;
        changed?: boolean;
        reason?: string;
      };

      const correctedText =
        typeof parsed.correctedText === 'string' && parsed.correctedText.trim()
          ? parsed.correctedText.trim()
          : boundedText;
      const confidence =
        typeof parsed.confidence === 'number' && Number.isFinite(parsed.confidence)
          ? Math.max(0, Math.min(1, parsed.confidence))
          : 0.9;
      const changed =
        typeof parsed.changed === 'boolean'
          ? parsed.changed
          : correctedText.toLowerCase() !== boundedText.toLowerCase();
      const reason =
        typeof parsed.reason === 'string' ? parsed.reason.trim() : '';

      res.json({
        ok: true,
        correctedText,
        confidence,
        changed,
        reason,
      });
    } catch (err) {
      res.status(502).json({
        error: formatErrorMessage(err),
        correctedText: boundedText,
        confidence: 1,
        changed: false,
        reason: 'Fallback to raw transcript.',
      });
    }
  });

  const FALLBACK_MANIFEST = {
    name: 'Aria • Personal AI',
    short_name: 'Aria',
    description: 'Private personal AI assistant connected to your PC Agent.',
    start_url: './',
    display: 'standalone',
    background_color: '#090E1A',
    theme_color: '#090E1A',
    icons: [
      {
        src: './favicon.svg',
        sizes: 'any',
        type: 'image/svg+xml',
        purpose: 'any maskable',
      },
    ],
  };

  app.get('/manifest.webmanifest', (_req, res) => {
    const candidates = [
      path.resolve(__dirname, 'dist', 'manifest.webmanifest'),
      path.resolve(__dirname, 'public', 'manifest.webmanifest'),
    ];
    for (const file of candidates) {
      try {
        if (fs.existsSync(file)) {
          const raw = fs.readFileSync(file, 'utf8');
          JSON.parse(raw); // Verify valid JSON before serving
          res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
          res.setHeader('Cache-Control', 'no-cache');
          res.status(200).send(raw);
          return;
        }
      } catch {
        // Fall through to minimal valid JSON manifest
      }
    }
    res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache');
    res.status(200).send(JSON.stringify(FALLBACK_MANIFEST, null, 2));
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Aria • Personal AI server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
