import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';

export const GITHUB_REPO_SLUG = 'darkeryt20-web/Aria';
export const GITHUB_HTTPS_URL = `https://github.com/${GITHUB_REPO_SLUG}.git`;
export const GITHUB_SSH_URL = `git@github.com:${GITHUB_REPO_SLUG}.git`;

export type GithubPushScope =
  | 'web_bundles'
  | 'pc_backend'
  | 'desktop_app'
  | 'extension'
  | 'all';

export type GithubPushStage =
  | 'preparing'
  | 'committing'
  | 'pushing'
  | 'done'
  | 'error';

export interface GithubPushProgressEvent {
  stage: GithubPushStage;
  message: string;
}

export interface GithubPushOptions {
  rootDir: string;
  branch?: string;
  commitMessage?: string;
  scope?: GithubPushScope;
  onProgress?: (evt: GithubPushProgressEvent) => void;
}

export interface GithubPushResult {
  ok: boolean;
  upToDate?: boolean;
  initializedRepo?: boolean;
  repo: string;
  branch: string;
  scope: GithubPushScope;
  commitSha?: string;
  shortSha?: string;
  filesChanged: number;
  filesStaged: number;
  remoteMode?: 'https-token' | 'https-credential' | 'ssh';
  message: string;
  error?: string;
}

const VALID_SCOPES = new Set<GithubPushScope>([
  'web_bundles',
  'pc_backend',
  'desktop_app',
  'extension',
  'all',
]);

const SKIP_DIR_NAMES = new Set([
  '.git',
  'node_modules',
  'dist',
  'build',
  'coverage',
  'runtime',
  'data',
  'cache',
  'downloads',
  'backups',
  'pending-update',
  '.next',
  '.vite',
]);

const ROOT_FILES_WEB_BUNDLES = [
  'index.html',
  'package.json',
  'package-lock.json',
  'bun.lock',
  'tsconfig.json',
  'vite.config.ts',
  'metadata.json',
  '.gitignore',
  '.env.example',
  'server.ts',
];

function getConfiguredGithubToken(): string {
  const candidates = [
    process.env.GITHUB_TOKEN,
    process.env.ARIA_GITHUB_TOKEN,
    process.env.GH_TOKEN,
  ];
  for (const c of candidates) {
    const cleaned = typeof c === 'string' ? c.trim() : '';
    if (cleaned && cleaned !== 'MY_GITHUB_TOKEN') {
      return cleaned;
    }
  }
  return '';
}

export function sanitizeSecretText(text: string, token?: string): string {
  let cleaned = String(text || '');
  if (token) {
    cleaned = cleaned.split(token).join('[REDACTED]');
    const basicB64 = Buffer.from(`x-access-token:${token}`, 'utf8').toString('base64');
    cleaned = cleaned.split(basicB64).join('[REDACTED]');
  }
  cleaned = cleaned
    .replace(/gh[pousr]_[A-Za-z0-9_]{10,}/g, '[REDACTED_TOKEN]')
    .replace(/github_pat_[A-Za-z0-9_]{10,}/g, '[REDACTED_TOKEN]')
    .replace(/https:\/\/[^@\s]+@github\.com/gi, 'https://[REDACTED]@github.com')
    .replace(/Authorization:\s*Basic\s+[A-Za-z0-9+/=]+/gi, 'Authorization: Basic [REDACTED]');
  return cleaned;
}

export function isExcludedReleasePath(relPosix: string): boolean {
  const norm = String(relPosix || '')
    .replace(/\\/g, '/')
    .replace(/^\/+/, '');
  if (!norm) return true;
  const parts = norm.split('/');
  for (const seg of parts.slice(0, -1)) {
    if (SKIP_DIR_NAMES.has(seg)) return true;
  }
  const base = parts[parts.length - 1] || '';
  if (SKIP_DIR_NAMES.has(base)) return true;
  if (base === '.env' || (base.startsWith('.env.') && base !== '.env.example')) {
    return true;
  }
  if (
    /\.(db|sqlite|sqlite3|db-wal|db-shm|log|pid|exe|tmp|bak)$/i.test(base) ||
    base === '.DS_Store'
  ) {
    return true;
  }
  if (norm === 'pc-agent/restart.bat' || norm === 'pc-agent/bridge-config.json' || norm === 'electron/bridge-config.json') {
    return true;
  }
  return false;
}

function validateBranchName(raw?: string): string {
  const trimmed = String(raw || 'main').trim();
  if (!trimmed) return 'main';
  if (
    trimmed.length > 80 ||
    trimmed.startsWith('-') ||
    trimmed.includes('..') ||
    !/^[a-zA-Z0-9._/-]+$/.test(trimmed)
  ) {
    throw new Error('Invalid branch name. Use letters, numbers, dots, dashes, underscores, or slashes.');
  }
  return trimmed;
}

function validateScope(raw?: string): GithubPushScope {
  const val = String(raw || 'web_bundles').trim() as GithubPushScope;
  return VALID_SCOPES.has(val) ? val : 'web_bundles';
}

function runGit(
  args: string[],
  opts: { cwd: string; timeout?: number; token?: string },
): Promise<{ ok: boolean; code: number; stdout: string; stderr: string }> {
  const timeout = opts.timeout ?? 60000;
  const extraEnv: Record<string, string> = {
    GIT_TERMINAL_PROMPT: '0',
    GCM_INTERACTIVE: 'never',
  };
  if (opts.token) {
    const basicAuth = Buffer.from(`x-access-token:${opts.token}`, 'utf8').toString('base64');
    extraEnv.GIT_CONFIG_COUNT = '1';
    extraEnv.GIT_CONFIG_KEY_0 = 'http.https://github.com/.extraheader';
    extraEnv.GIT_CONFIG_VALUE_0 = `Authorization: Basic ${basicAuth}`;
  }

  return new Promise((resolve) => {
    execFile(
      'git',
      args,
      {
        cwd: opts.cwd,
        timeout,
        maxBuffer: 8 * 1024 * 1024,
        windowsHide: true,
        env: {
          ...process.env,
          ...extraEnv,
        },
      },
      (err, stdout, stderr) => {
        resolve({
          ok: !err,
          code: err && typeof (err as NodeJS.ErrnoException).code === 'number'
            ? Number((err as NodeJS.ErrnoException).code)
            : err
              ? -1
              : 0,
          stdout: sanitizeSecretText(String(stdout || ''), opts.token).trim(),
          stderr: sanitizeSecretText(String(stderr || ''), opts.token).trim(),
        });
      },
    );
  });
}

function copyFilteredTree(
  srcRoot: string,
  destRoot: string,
  relSubdir: string,
): number {
  const srcAbs = path.resolve(srcRoot, relSubdir);
  const destAbs = path.resolve(destRoot, relSubdir);
  if (
    !srcAbs.startsWith(path.resolve(srcRoot) + path.sep) &&
    srcAbs !== path.resolve(srcRoot)
  ) {
    return 0;
  }
  if (!fs.existsSync(srcAbs)) return 0;

  let copied = 0;
  const stat = fs.statSync(srcAbs);
  if (stat.isFile()) {
    const relPosix = relSubdir.replace(/\\/g, '/');
    if (isExcludedReleasePath(relPosix)) return 0;
    fs.mkdirSync(path.dirname(destAbs), { recursive: true });
    fs.copyFileSync(srcAbs, destAbs);
    return 1;
  }

  if (!stat.isDirectory()) return 0;

  const walk = (curSrc: string, curRel: string) => {
    const entries = fs.readdirSync(curSrc, { withFileTypes: true });
    for (const ent of entries) {
      const nextRel = curRel ? `${curRel}/${ent.name}` : ent.name;
      if (isExcludedReleasePath(nextRel)) continue;
      const absItem = path.join(curSrc, ent.name);
      const targetItem = path.join(destRoot, nextRel);
      if (ent.isDirectory()) {
        walk(absItem, nextRel);
      } else if (ent.isFile()) {
        fs.mkdirSync(path.dirname(targetItem), { recursive: true });
        fs.copyFileSync(absItem, targetItem);
        copied += 1;
      }
    }
  };

  walk(srcAbs, relSubdir.replace(/\\/g, '/'));
  return copied;
}

function clearDirectoryScope(stageRoot: string, relDir: string) {
  const target = path.resolve(stageRoot, relDir);
  if (!target.startsWith(path.resolve(stageRoot) + path.sep)) return;
  if (fs.existsSync(target)) {
    fs.rmSync(target, { recursive: true, force: true });
  }
}

function copyScopeIntoStage(
  sourceRoot: string,
  stageRoot: string,
  scope: GithubPushScope,
): number {
  let count = 0;

  const syncWebFiles = () => {
    for (const dirName of ['src', 'server', 'public', 'scripts']) {
      clearDirectoryScope(stageRoot, dirName);
      count += copyFilteredTree(sourceRoot, stageRoot, dirName);
    }
    for (const rootFile of ROOT_FILES_WEB_BUNDLES) {
      count += copyFilteredTree(sourceRoot, stageRoot, rootFile);
    }
  };

  const syncPcBackend = () => {
    clearDirectoryScope(stageRoot, 'pc-agent');
    count += copyFilteredTree(sourceRoot, stageRoot, 'pc-agent');
  };

  const syncDesktopApp = () => {
    clearDirectoryScope(stageRoot, 'electron');
    count += copyFilteredTree(sourceRoot, stageRoot, 'electron');
  };

  const syncExtension = () => {
    clearDirectoryScope(stageRoot, 'aria-cookie-extension');
    count += copyFilteredTree(sourceRoot, stageRoot, 'aria-cookie-extension');
  };

  switch (scope) {
    case 'pc_backend':
      syncPcBackend();
      break;
    case 'desktop_app':
      syncDesktopApp();
      break;
    case 'extension':
      syncExtension();
      break;
    case 'web_bundles':
      syncWebFiles();
      // Always sync version manifests alongside web bundles so desktop updater sees version bumps
      count += copyFilteredTree(sourceRoot, stageRoot, 'pc-agent/version.json');
      count += copyFilteredTree(sourceRoot, stageRoot, 'electron/version.json');
      break;
    case 'all':
    default:
      syncWebFiles();
      syncPcBackend();
      syncDesktopApp();
      syncExtension();
      break;
  }

  return count;
}

export async function getGithubPushAuthStatus(rootDir: string) {
  const token = getConfiguredGithubToken();
  const gitCheck = await runGit(['--version'], { cwd: rootDir, timeout: 5000 });
  return {
    ok: true,
    gitAvailable: gitCheck.ok,
    repo: GITHUB_REPO_SLUG,
    httpsUrl: GITHUB_HTTPS_URL,
    sshUrl: GITHUB_SSH_URL,
    tokenConfigured: Boolean(token),
    authMode: token ? 'https_token' : 'credential_or_ssh',
    hint: token
      ? 'Server GITHUB_TOKEN is configured (HTTPS push ready; SSH fallback enabled).'
      : 'No server GITHUB_TOKEN env var set — will try local Git credentials or SSH key (git@github.com). For Cloud/Web hosts, set GITHUB_TOKEN in Settings → Secrets.',
  };
}

export async function pushReleaseToGithub(
  opts: GithubPushOptions,
): Promise<GithubPushResult> {
  const emit = opts.onProgress || (() => {});
  const sourceRoot = path.resolve(opts.rootDir);
  const scope = validateScope(opts.scope);
  const branch = validateBranchName(opts.branch);
  const token = getConfiguredGithubToken();

  let versionLabel = '1.0.0';
  try {
    const vPath = path.join(sourceRoot, 'pc-agent', 'version.json');
    if (fs.existsSync(vPath)) {
      const parsed = JSON.parse(fs.readFileSync(vPath, 'utf8')) as { version?: string };
      if (parsed.version) versionLabel = parsed.version.trim();
    }
  } catch {
    // ignore
  }

  const rawMsg = String(opts.commitMessage || '').trim();
  const commitMessage = (
    rawMsg || `chore(release): sync Web bundle v${versionLabel}`
  ).slice(0, 240);

  let stageDir = '';
  try {
    emit({ stage: 'preparing', message: 'Preparing clean release staging directory...' });

    const gitVersion = await runGit(['--version'], { cwd: sourceRoot, timeout: 5000 });
    if (!gitVersion.ok) {
      return {
        ok: false,
        repo: GITHUB_REPO_SLUG,
        branch,
        scope,
        filesChanged: 0,
        filesStaged: 0,
        message: 'Git is not installed on this host.',
        error: 'git executable unavailable.',
      };
    }

    stageDir = fs.mkdtempSync(path.join(os.tmpdir(), 'aria-gh-push-'));

    // Determine transport: HTTPS (with PAT if configured, or local credential helper) then SSH fallback
    const transports: Array<{
      mode: 'https-token' | 'https-credential' | 'ssh';
      url: string;
      useToken?: string;
    }> = [];
    if (token) {
      transports.push({ mode: 'https-token', url: GITHUB_HTTPS_URL, useToken: token });
    } else {
      transports.push({ mode: 'https-credential', url: GITHUB_HTTPS_URL });
    }
    transports.push({ mode: 'ssh', url: GITHUB_SSH_URL });

    let activeTransport: (typeof transports)[number] | null = null;
    let remoteHasBranch = false;
    let lastProbeErr = '';

    for (const candidate of transports) {
      const probe = await runGit(
        ['ls-remote', '--heads', candidate.url, `refs/heads/${branch}`],
        { cwd: stageDir, timeout: 20000, token: candidate.useToken },
      );
      if (probe.ok) {
        activeTransport = candidate;
        remoteHasBranch = Boolean(probe.stdout);
        break;
      }
      lastProbeErr = probe.stderr || `Failed connecting via ${candidate.mode}`;
    }

    if (!activeTransport) {
      const needsTokenHint = !token
        ? ' Set GITHUB_TOKEN in server environment / Secrets (or configure SSH key access for git@github.com:darkeryt20-web/Aria.git).'
        : ' Verify GITHUB_TOKEN has Contents write permission for darkeryt20-web/Aria.';
      return {
        ok: false,
        repo: GITHUB_REPO_SLUG,
        branch,
        scope,
        filesChanged: 0,
        filesStaged: 0,
        message: `Could not authenticate with GitHub (${GITHUB_REPO_SLUG}).${needsTokenHint}`,
        error: lastProbeErr,
      };
    }

    let initializedRepo = false;
    let repoWorkDir = stageDir;

    if (remoteHasBranch) {
      emit({
        stage: 'preparing',
        message: `Fetching ${branch} from ${GITHUB_REPO_SLUG} (${activeTransport.mode})...`,
      });
      const cloneDir = path.join(stageDir, 'repo');
      const cloneRes = await runGit(
        [
          'clone',
          '--depth',
          '1',
          '--branch',
          branch,
          '--single-branch',
          activeTransport.url,
          cloneDir,
        ],
        { cwd: stageDir, timeout: 60000, token: activeTransport.useToken },
      );
      if (!cloneRes.ok) {
        return {
          ok: false,
          repo: GITHUB_REPO_SLUG,
          branch,
          scope,
          filesChanged: 0,
          filesStaged: 0,
          remoteMode: activeTransport.mode,
          message: 'Failed to clone existing branch before staging files.',
          error: cloneRes.stderr || 'git clone failed',
        };
      }
      repoWorkDir = cloneDir;
    } else {
      initializedRepo = true;
      emit({
        stage: 'preparing',
        message: `Remote branch "${branch}" is empty/new — initializing repository...`,
      });
      const initRes = await runGit(['init'], { cwd: repoWorkDir, timeout: 10000 });
      if (!initRes.ok) {
        return {
          ok: false,
          repo: GITHUB_REPO_SLUG,
          branch,
          scope,
          filesChanged: 0,
          filesStaged: 0,
          message: 'Failed to initialize temporary Git staging repo.',
          error: initRes.stderr,
        };
      }
      await runGit(['checkout', '-B', branch], { cwd: repoWorkDir, timeout: 8000 });
      await runGit(['remote', 'add', 'origin', activeTransport.url], {
        cwd: repoWorkDir,
        timeout: 8000,
      });
    }

    // Configure commit author inside isolated staging repo only
    await runGit(['config', 'user.name', 'Aria Release Bot'], {
      cwd: repoWorkDir,
      timeout: 5000,
    });
    await runGit(['config', 'user.email', 'aria-release@users.noreply.github.com'], {
      cwd: repoWorkDir,
      timeout: 5000,
    });

    emit({ stage: 'preparing', message: `Staging ${scope} release files (secrets excluded)...` });
    const filesStaged = copyScopeIntoStage(sourceRoot, repoWorkDir, scope);
    if (filesStaged === 0) {
      return {
        ok: false,
        repo: GITHUB_REPO_SLUG,
        branch,
        scope,
        filesChanged: 0,
        filesStaged: 0,
        message: `No release files were found for scope "${scope}".`,
      };
    }

    const addRes = await runGit(['add', '-A'], { cwd: repoWorkDir, timeout: 20000 });
    if (!addRes.ok) {
      return {
        ok: false,
        repo: GITHUB_REPO_SLUG,
        branch,
        scope,
        filesChanged: 0,
        filesStaged,
        message: 'Failed staging release files.',
        error: addRes.stderr,
      };
    }

    // Double-check staged paths to guarantee zero secrets/runtime DBs ever get committed
    const cachedList = await runGit(['diff', '--cached', '--name-only'], {
      cwd: repoWorkDir,
      timeout: 10000,
    });
    const changedPaths = cachedList.stdout
      ? cachedList.stdout.split(/\r?\n/).filter(Boolean)
      : [];
    const unsafeStaged = changedPaths.filter((p) => isExcludedReleasePath(p));
    if (unsafeStaged.length > 0) {
      return {
        ok: false,
        repo: GITHUB_REPO_SLUG,
        branch,
        scope,
        filesChanged: 0,
        filesStaged,
        message: `Aborted safely: protected runtime/secret file detected in staging (${unsafeStaged[0]}).`,
      };
    }

    if (changedPaths.length === 0 && !initializedRepo) {
      const headRes = await runGit(['rev-parse', 'HEAD'], { cwd: repoWorkDir, timeout: 5000 });
      const headSha = headRes.ok ? headRes.stdout.trim() : '';
      return {
        ok: true,
        upToDate: true,
        repo: GITHUB_REPO_SLUG,
        branch,
        scope,
        commitSha: headSha,
        shortSha: headSha ? headSha.slice(0, 7) : undefined,
        filesChanged: 0,
        filesStaged,
        remoteMode: activeTransport.mode,
        message: `GitHub (${GITHUB_REPO_SLUG}:${branch}) is already up to date — no file changes to push.`,
      };
    }

    emit({
      stage: 'committing',
      message: `Committing ${changedPaths.length} changed file(s) to ${branch}...`,
    });
    const commitRes = await runGit(['commit', '-m', commitMessage], {
      cwd: repoWorkDir,
      timeout: 25000,
    });
    if (!commitRes.ok) {
      return {
        ok: false,
        repo: GITHUB_REPO_SLUG,
        branch,
        scope,
        filesChanged: changedPaths.length,
        filesStaged,
        message: 'Git commit failed in staging directory.',
        error: commitRes.stderr || commitRes.stdout,
      };
    }

    await runGit(['branch', '-M', branch], { cwd: repoWorkDir, timeout: 6000 });

    emit({
      stage: 'pushing',
      message: `Pushing commit to ${GITHUB_REPO_SLUG} (${branch})...`,
    });

    const pushRes = await runGit(['push', '-u', activeTransport.url, branch], {
      cwd: repoWorkDir,
      timeout: 90000,
      token: activeTransport.useToken,
    });
    if (!pushRes.ok) {
      return {
        ok: false,
        repo: GITHUB_REPO_SLUG,
        branch,
        scope,
        filesChanged: changedPaths.length,
        filesStaged,
        remoteMode: activeTransport.mode,
        message: `Push to ${GITHUB_REPO_SLUG} (${branch}) failed. Check write permissions or SSH key.`,
        error: pushRes.stderr || pushRes.stdout,
      };
    }

    const revRes = await runGit(['rev-parse', 'HEAD'], { cwd: repoWorkDir, timeout: 5000 });
    const commitSha = revRes.ok ? revRes.stdout.trim() : '';
    const shortSha = commitSha ? commitSha.slice(0, 7) : '';

    const result: GithubPushResult = {
      ok: true,
      upToDate: false,
      initializedRepo,
      repo: GITHUB_REPO_SLUG,
      branch,
      scope,
      commitSha,
      shortSha,
      filesChanged: changedPaths.length,
      filesStaged,
      remoteMode: activeTransport.mode,
      message: `${initializedRepo ? 'Initialized and pushed' : 'Pushed'} ${changedPaths.length} file(s) to ${GITHUB_REPO_SLUG}:${branch}${shortSha ? ` (${shortSha})` : ''}.`,
    };
    emit({ stage: 'done', message: result.message });
    return result;
  } catch (err) {
    const errMsg = sanitizeSecretText(
      err instanceof Error ? err.message : String(err),
      token,
    );
    emit({ stage: 'error', message: errMsg });
    return {
      ok: false,
      repo: GITHUB_REPO_SLUG,
      branch,
      scope,
      filesChanged: 0,
      filesStaged: 0,
      message: errMsg || 'GitHub upload failed unexpectedly.',
      error: errMsg,
    };
  } finally {
    if (stageDir && fs.existsSync(stageDir)) {
      try {
        fs.rmSync(stageDir, { recursive: true, force: true });
      } catch {
        // Ignore temp cleanup failure
      }
    }
  }
}
