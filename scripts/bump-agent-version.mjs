#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

function bumpPatch(versionStr) {
  const cleaned = String(versionStr || '').trim().replace(/^v/i, '');
  const match = cleaned.match(/^(\d+)\.(\d+)\.(\d+)$/);
  if (!match) return '1.3.6';
  return `${Number(match[1])}.${Number(match[2])}.${Number(match[3]) + 1}`;
}

const agentPkgPath = path.join(ROOT_DIR, 'pc-agent', 'package.json');
const agentVersionPath = path.join(ROOT_DIR, 'pc-agent', 'version.json');
const electronPkgPath = path.join(ROOT_DIR, 'electron', 'package.json');
const electronVersionPath = path.join(ROOT_DIR, 'electron', 'version.json');

const agentPkg = JSON.parse(fs.readFileSync(agentPkgPath, 'utf8'));
const nextVersion = bumpPatch(agentPkg.version);
const nowIso = new Date().toISOString();

agentPkg.version = nextVersion;
fs.writeFileSync(agentPkgPath, `${JSON.stringify(agentPkg, null, 2)}\n`, 'utf8');

fs.writeFileSync(
  agentVersionPath,
  `${JSON.stringify({ version: nextVersion, desktopVersion: nextVersion, updatedAt: nowIso }, null, 2)}\n`,
  'utf8',
);

if (fs.existsSync(electronPkgPath)) {
  const electronPkg = JSON.parse(fs.readFileSync(electronPkgPath, 'utf8'));
  electronPkg.version = nextVersion;
  fs.writeFileSync(electronPkgPath, `${JSON.stringify(electronPkg, null, 2)}\n`, 'utf8');
}

fs.writeFileSync(
  electronVersionPath,
  `${JSON.stringify({ version: nextVersion, agentVersion: nextVersion, updatedAt: nowIso }, null, 2)}\n`,
  'utf8',
);

console.log(`Bumped Aria Agent & Desktop Shell version to v${nextVersion}`);
