import type { AuthVaultCookieStatus, AuthVaultStatus } from '../types/chat';

export const MAX_AUTH_FILE_BYTES = 512 * 1024; // 512 KB per file

export interface ParsedAuthUploadPayload {
  ytCookiesNetscape?: string;
  discordCookiesNetscape?: string;
  discordToken?: string;
}

export interface ParsedAuthUploadResult {
  payload: ParsedAuthUploadPayload;
  summary: {
    ytCookies?: AuthVaultCookieStatus;
    discordCookies?: AuthVaultCookieStatus;
    hasDiscordToken: boolean;
    maskedToken?: string | null;
    decodedUserId?: string | null;
  };
  acceptedFiles: string[];
  warnings: string[];
  errors: string[];
}

interface ParsedCookieLine {
  rawLine: string;
  domain: string;
  name: string;
  expiresSec: number;
}

const YT_AUTH_COOKIE_NAMES = new Set([
  'SID',
  'HSID',
  'SSID',
  'APISID',
  'SAPISID',
  '__Secure-1PSID',
  '__Secure-3PSID',
  '__Secure-1PAPISID',
  '__Secure-3PAPISID',
  'LOGIN_INFO',
]);

const DISCORD_AUTH_COOKIE_NAMES = new Set([
  '__dcfduid',
  '__sdcfduid',
  'cf_clearance',
  '_cfuvid',
]);

export function maskDiscordToken(raw: string): string | null {
  const token = String(raw || '').trim().replace(/^"|"$/g, '').trim();
  if (!token) return null;
  if (token.length <= 10) return '****';
  return `${token.slice(0, 4)}...${token.slice(-4)}`;
}

export function decodeDiscordUserId(raw: string): string | null {
  const token = String(raw || '').trim().replace(/^"|"$/g, '').trim();
  if (!token) return null;
  const firstSegment = token.split('.')[0];
  if (!firstSegment || !/^[A-Za-z0-9_-]{8,64}$/.test(firstSegment)) {
    return null;
  }
  try {
    const base64 = firstSegment.replace(/-/g, '+').replace(/_/g, '/');
    const padLen = (4 - (base64.length % 4)) % 4;
    const decoded = atob(base64 + '='.repeat(padLen));
    if (/^\d{15,22}$/.test(decoded)) {
      return decoded;
    }
  } catch {
    // Ignore non-standard token prefix
  }
  return null;
}

function normalizeCookieDomain(rawDomain: string): string {
  return rawDomain.trim().toLowerCase().replace(/^#httponly_/, '');
}

function isYoutubeDomain(domain: string): boolean {
  const clean = normalizeCookieDomain(domain);
  return clean === 'youtube.com' || clean === '.youtube.com' || clean.endsWith('.youtube.com');
}

function isDiscordDomain(domain: string): boolean {
  const clean = normalizeCookieDomain(domain);
  return clean === 'discord.com' || clean === '.discord.com' || clean.endsWith('.discord.com');
}

export function buildNetscapeSummary(
  cookies: ParsedCookieLine[],
  nowSec = Math.floor(Date.now() / 1000),
): AuthVaultCookieStatus {
  if (cookies.length === 0) {
    return {
      status: 'missing',
      cookieCount: 0,
      validCount: 0,
      expiredCount: 0,
      domains: [],
      hasAuthMarkers: false,
      expiresAt: null,
      updatedAt: null,
    };
  }

  let validCount = 0;
  let expiredCount = 0;
  let maxExpirySec = 0;
  let hasAuthMarkers = false;
  const domains = new Set<string>();

  for (const c of cookies) {
    const cleanDomain = normalizeCookieDomain(c.domain);
    if (cleanDomain && domains.size < 10) {
      domains.add(cleanDomain);
    }
    if (
      (isYoutubeDomain(cleanDomain) && YT_AUTH_COOKIE_NAMES.has(c.name)) ||
      (isDiscordDomain(cleanDomain) && DISCORD_AUTH_COOKIE_NAMES.has(c.name))
    ) {
      hasAuthMarkers = true;
    }
    if (c.expiresSec === 0 || c.expiresSec > nowSec) {
      validCount += 1;
      if (c.expiresSec > 0 && c.expiresSec > maxExpirySec) {
        maxExpirySec = c.expiresSec;
      }
    } else {
      expiredCount += 1;
      if (c.expiresSec > maxExpirySec) maxExpirySec = c.expiresSec;
    }
  }

  return {
    status: validCount > 0 ? 'saved' : 'expired',
    cookieCount: cookies.length,
    validCount,
    expiredCount,
    domains: Array.from(domains),
    hasAuthMarkers,
    expiresAt: maxExpirySec > 0 ? new Date(maxExpirySec * 1000).toISOString() : null,
    updatedAt: new Date().toISOString(),
  };
}

function formatNetscapeFile(lines: ParsedCookieLine[]): string {
  return [
    '# Netscape HTTP Cookie File',
    '# Validated by Aria Web UI',
    '',
    ...lines.map((l) => l.rawLine),
    '',
  ].join('\n');
}

export function parseNetscapeCookieText(text: string): {
  validHeader: boolean;
  ytLines: ParsedCookieLine[];
  discordLines: ParsedCookieLine[];
  otherDomainCount: number;
  invalidLineCount: number;
} {
  const rawLines = text.split(/\r?\n/);
  const hasNetscapeHeader = rawLines.some((line) =>
    /^#\s*(Netscape\s+)?HTTP\s+Cookie\s+File/i.test(line.trim()),
  );

  const ytLines: ParsedCookieLine[] = [];
  const discordLines: ParsedCookieLine[] = [];
  let otherDomainCount = 0;
  let invalidLineCount = 0;
  let dataLineCount = 0;

  for (const originalLine of rawLines) {
    const trimmed = originalLine.trim();
    if (!trimmed) continue;

    const isHttpOnlyComment = trimmed.toLowerCase().startsWith('#httponly_');
    if (trimmed.startsWith('#') && !isHttpOnlyComment) {
      continue;
    }

    const parts = originalLine.split('\t');
    if (parts.length < 7) {
      invalidLineCount += 1;
      continue;
    }

    const domain = parts[0].trim();
    const flag = parts[1].trim().toUpperCase();
    const cookiePath = parts[2].trim();
    const secure = parts[3].trim().toUpperCase();
    const expiresRaw = parts[4].trim();
    const name = parts[5].trim();
    const value = parts.slice(6).join('\t');

    if (
      !domain ||
      (flag !== 'TRUE' && flag !== 'FALSE') ||
      !cookiePath ||
      (secure !== 'TRUE' && secure !== 'FALSE') ||
      !/^\d+$/.test(expiresRaw) ||
      !name
    ) {
      invalidLineCount += 1;
      continue;
    }

    dataLineCount += 1;
    const expiresSec = Math.max(0, parseInt(expiresRaw, 10) || 0);
    const entry: ParsedCookieLine = {
      rawLine: [domain, flag, cookiePath, secure, String(expiresSec), name, value].join('\t'),
      domain,
      name,
      expiresSec,
    };

    if (isYoutubeDomain(domain)) {
      ytLines.push(entry);
    } else if (isDiscordDomain(domain)) {
      discordLines.push(entry);
    } else {
      otherDomainCount += 1;
    }
  }

  return {
    validHeader: hasNetscapeHeader || dataLineCount > 0,
    ytLines,
    discordLines,
    otherDomainCount,
    invalidLineCount,
  };
}

export function extractAuthFromJsonObject(
  obj: Record<string, unknown>,
): {
  ytText: string;
  discordText: string;
  discordToken: string;
} {
  const ytText =
    typeof obj.ytCookiesNetscape === 'string'
      ? obj.ytCookiesNetscape
      : typeof obj.youtubeCookies === 'string'
        ? obj.youtubeCookies
        : '';
  const discordText =
    typeof obj.discordCookiesNetscape === 'string'
      ? obj.discordCookiesNetscape
      : typeof obj.discordCookies === 'string'
        ? obj.discordCookies
        : '';

  const tokenCandidate =
    typeof obj.discordToken === 'string'
      ? obj.discordToken
      : typeof obj.discordUserToken === 'string'
        ? obj.discordUserToken
        : typeof obj.token === 'string'
          ? obj.token
          : '';

  const cleanToken = tokenCandidate.trim().replace(/^"|"$/g, '').trim();
  const discordToken = cleanToken.length >= 20 && !/\s/.test(cleanToken) ? cleanToken : '';

  return { ytText, discordText, discordToken };
}

export function validateAuthPayload(input: {
  ytCookiesNetscape?: string;
  discordCookiesNetscape?: string;
  discordToken?: string;
}): ParsedAuthUploadResult {
  const ytLinesAll: ParsedCookieLine[] = [];
  const discordLinesAll: ParsedCookieLine[] = [];
  const warnings: string[] = [];
  const errors: string[] = [];

  if (typeof input.ytCookiesNetscape === 'string' && input.ytCookiesNetscape.trim()) {
    const parsed = parseNetscapeCookieText(input.ytCookiesNetscape);
    if (!parsed.validHeader) {
      errors.push('Invalid YouTube Netscape cookie format.');
    } else if (parsed.ytLines.length === 0) {
      warnings.push('No .youtube.com cookies found in YouTube cookie payload.');
    } else {
      ytLinesAll.push(...parsed.ytLines);
    }
  }

  if (
    typeof input.discordCookiesNetscape === 'string' &&
    input.discordCookiesNetscape.trim()
  ) {
    const parsed = parseNetscapeCookieText(input.discordCookiesNetscape);
    if (!parsed.validHeader) {
      errors.push('Invalid Discord Netscape cookie format.');
    } else if (parsed.discordLines.length === 0) {
      warnings.push('No .discord.com cookies found in Discord cookie payload.');
    } else {
      discordLinesAll.push(...parsed.discordLines);
    }
  }

  let cleanToken = '';
  if (typeof input.discordToken === 'string' && input.discordToken.trim()) {
    const candidate = input.discordToken.trim().replace(/^"|"$/g, '').trim();
    if (candidate.length >= 20 && candidate.length <= 256 && !/\s/.test(candidate)) {
      cleanToken = candidate;
    } else {
      errors.push('Discord token format looks invalid.');
    }
  }

  const dedupeLines = (lines: ParsedCookieLine[]) => {
    const seen = new Set<string>();
    const out: ParsedCookieLine[] = [];
    for (const line of lines) {
      const parts = line.rawLine.split('\t');
      const key = `${parts[0]}|${parts[2]}|${parts[5]}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(line);
    }
    return out;
  };

  const ytUnique = dedupeLines(ytLinesAll);
  const discordUnique = dedupeLines(discordLinesAll);
  const payload: ParsedAuthUploadPayload = {};
  if (ytUnique.length > 0) {
    payload.ytCookiesNetscape = formatNetscapeFile(ytUnique);
  }
  if (discordUnique.length > 0) {
    payload.discordCookiesNetscape = formatNetscapeFile(discordUnique);
  }
  if (cleanToken) {
    payload.discordToken = cleanToken;
  }

  return {
    payload,
    summary: {
      ytCookies: ytUnique.length > 0 ? buildNetscapeSummary(ytUnique) : undefined,
      discordCookies:
        discordUnique.length > 0 ? buildNetscapeSummary(discordUnique) : undefined,
      hasDiscordToken: Boolean(cleanToken),
      maskedToken: cleanToken ? maskDiscordToken(cleanToken) : null,
      decodedUserId: cleanToken ? decodeDiscordUserId(cleanToken) : null,
    },
    acceptedFiles: [],
    warnings,
    errors,
  };
}

export async function parseAuthUploadFiles(
  fileList: File[] | FileList,
): Promise<ParsedAuthUploadResult> {
  const files = Array.from(fileList);
  const ytLines: ParsedCookieLine[] = [];
  const discordLines: ParsedCookieLine[] = [];
  let discordToken = '';
  const acceptedFiles: string[] = [];
  const warnings: string[] = [];
  const errors: string[] = [];

  for (const file of files) {
    const lowerName = file.name.toLowerCase();
    const validExt =
      lowerName.endsWith('.txt') ||
      lowerName.endsWith('.cookies') ||
      lowerName.endsWith('.json');

    if (!validExt) {
      errors.push(`Skipped "${file.name}": only .txt, .cookies, or .json files are supported.`);
      continue;
    }

    if (file.size > MAX_AUTH_FILE_BYTES) {
      errors.push(`Skipped "${file.name}": file exceeds 512 KB limit.`);
      continue;
    }

    let text = '';
    try {
      text = await file.text();
    } catch {
      errors.push(`Could not read "${file.name}".`);
      continue;
    }

    if (lowerName.endsWith('.json')) {
      try {
        const parsedJson = JSON.parse(text) as unknown;
        if (!parsedJson || typeof parsedJson !== 'object' || Array.isArray(parsedJson)) {
          errors.push(`"${file.name}" is not a valid JSON object.`);
          continue;
        }
        const extracted = extractAuthFromJsonObject(parsedJson as Record<string, unknown>);
        let used = false;
        if (extracted.ytText) {
          const ytParsed = parseNetscapeCookieText(extracted.ytText);
          if (ytParsed.ytLines.length > 0) {
            ytLines.push(...ytParsed.ytLines);
            used = true;
          }
        }
        if (extracted.discordText) {
          const dcParsed = parseNetscapeCookieText(extracted.discordText);
          if (dcParsed.discordLines.length > 0) {
            discordLines.push(...dcParsed.discordLines);
            used = true;
          }
        }
        if (extracted.discordToken) {
          discordToken = extracted.discordToken;
          used = true;
        }
        if (used) {
          acceptedFiles.push(file.name);
        } else {
          warnings.push(`No recognized YouTube/Discord auth fields found in "${file.name}".`);
        }
      } catch {
        errors.push(`Failed to parse JSON in "${file.name}".`);
      }
      continue;
    }

    const parsed = parseNetscapeCookieText(text);
    if (!parsed.validHeader) {
      errors.push(
        `"${file.name}" is not a valid Netscape HTTP Cookie File (# Netscape HTTP Cookie File).`,
      );
      continue;
    }

    const matchedAny = parsed.ytLines.length > 0 || parsed.discordLines.length > 0;
    if (parsed.ytLines.length > 0) {
      ytLines.push(...parsed.ytLines);
    }
    if (parsed.discordLines.length > 0) {
      discordLines.push(...parsed.discordLines);
    }
    if (matchedAny) {
      acceptedFiles.push(file.name);
      if (parsed.otherDomainCount > 0) {
        warnings.push(
          `Ignored ${parsed.otherDomainCount} non-YouTube/Discord cookie(s) in "${file.name}".`,
        );
      }
    } else {
      warnings.push(
        `No .youtube.com or .discord.com cookies found in "${file.name}".`,
      );
    }
  }

  const dedupeLines = (lines: ParsedCookieLine[]) => {
    const seen = new Set<string>();
    const out: ParsedCookieLine[] = [];
    for (const line of lines) {
      const parts = line.rawLine.split('\t');
      const key = `${parts[0]}|${parts[2]}|${parts[5]}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(line);
    }
    return out;
  };

  const ytUnique = dedupeLines(ytLines);
  const discordUnique = dedupeLines(discordLines);
  const payload: ParsedAuthUploadPayload = {};

  if (ytUnique.length > 0) {
    payload.ytCookiesNetscape = formatNetscapeFile(ytUnique);
  }
  if (discordUnique.length > 0) {
    payload.discordCookiesNetscape = formatNetscapeFile(discordUnique);
  }
  if (discordToken) {
    payload.discordToken = discordToken;
  }

  return {
    payload,
    summary: {
      ytCookies: ytUnique.length > 0 ? buildNetscapeSummary(ytUnique) : undefined,
      discordCookies:
        discordUnique.length > 0 ? buildNetscapeSummary(discordUnique) : undefined,
      hasDiscordToken: Boolean(discordToken),
      maskedToken: discordToken ? maskDiscordToken(discordToken) : null,
      decodedUserId: discordToken ? decodeDiscordUserId(discordToken) : null,
    },
    acceptedFiles,
    warnings,
    errors,
  };
}

export function createEmptyAuthVaultStatus(): AuthVaultStatus {
  return {
    ytCookies: {
      status: 'missing',
      cookieCount: 0,
      validCount: 0,
      expiredCount: 0,
      domains: [],
      hasAuthMarkers: false,
      expiresAt: null,
      updatedAt: null,
    },
    discordCookies: {
      status: 'missing',
      cookieCount: 0,
      validCount: 0,
      expiredCount: 0,
      domains: [],
      hasAuthMarkers: false,
      expiresAt: null,
      updatedAt: null,
    },
    discordToken: {
      status: 'missing',
      tokenPresent: false,
      maskedToken: null,
      decodedUserId: null,
      gatewayState: 'DISCONNECTED',
      updatedAt: null,
    },
  };
}
