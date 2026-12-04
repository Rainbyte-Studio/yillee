#!/usr/bin/env node
// Yillee versioning tool. See docs/VERSIONING.md.
//
//   node scripts/version.mjs bump <patch|minor|major> "Summary of the change"
//   node scripts/version.mjs check [--base <git-ref>]
//   node scripts/version.mjs changelog
//
// Source of truth: `version` in package.json. Every release has a matching entry at the
// top of src/config/changelog.ts (shown in the app under Settings → About → What's new).
// CHANGELOG.md is generated from that file.
//
// Runs on Node 22 with built-in TypeScript type stripping (imports changelog.ts directly).

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PKG_PATH = path.join(ROOT, 'package.json');
const CHANGELOG_TS_PATH = path.join(ROOT, 'src/config/changelog.ts');
const CHANGELOG_MD_PATH = path.join(ROOT, 'CHANGELOG.md');
const ARRAY_ANCHOR = 'export const YILLE_CHANGELOG: ChangelogEntry[] = [';
const PLACEHOLDER = 'TODO: describe this change for users';

const SEMVER = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;

export function parseSemver(version) {
  const match = SEMVER.exec(String(version ?? '').trim());
  if (!match) return null;
  return match.slice(1, 4).map(Number);
}

export function compareSemver(a, b) {
  const pa = parseSemver(a);
  const pb = parseSemver(b);
  if (!pa || !pb) throw new Error(`Invalid version: ${!pa ? a : b}`);
  for (let i = 0; i < 3; i += 1) {
    if (pa[i] !== pb[i]) return pa[i] > pb[i] ? 1 : -1;
  }
  return 0;
}

export function bumpSemver(version, level) {
  const parts = parseSemver(version);
  if (!parts) throw new Error(`Invalid current version: ${version}`);
  const [major, minor, patch] = parts;
  if (level === 'major') return `${major + 1}.0.0`;
  if (level === 'minor') return `${major}.${minor + 1}.0`;
  if (level === 'patch') return `${major}.${minor}.${patch + 1}`;
  throw new Error(`Bump level must be patch, minor or major (got "${level}")`);
}

function readPackageVersion(text = fs.readFileSync(PKG_PATH, 'utf8')) {
  return JSON.parse(text).version;
}

async function loadChangelog() {
  const url = `${pathToFileURL(CHANGELOG_TS_PATH).href}?t=${Date.now()}`;
  const mod = await import(url);
  return mod.YILLE_CHANGELOG;
}

function todayAthens() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Athens' }).format(new Date());
}

export function renderChangelogMarkdown(entries) {
  const lines = [
    '# Changelog',
    '',
    'All notable changes to Yillee. Generated from `src/config/changelog.ts` by',
    '`node scripts/version.mjs changelog` — do not edit by hand. Versioning rules: `docs/VERSIONING.md`.',
    '',
  ];
  for (const entry of entries) {
    lines.push(`## ${entry.version} — ${entry.date} (${entry.channel})`, '', entry.summary, '');
    for (const item of entry.highlights) lines.push(`- ${item}`);
    lines.push('');
  }
  return lines.join('\n');
}

export function validateChangelog(entries, packageVersion) {
  const errors = [];
  if (!Array.isArray(entries) || entries.length === 0) {
    return ['src/config/changelog.ts has no entries.'];
  }
  if (!parseSemver(packageVersion)) errors.push(`package.json version "${packageVersion}" is not MAJOR.MINOR.PATCH.`);
  if (entries[0].version !== packageVersion) {
    errors.push(
      `Latest changelog entry is ${entries[0].version} but package.json is ${packageVersion}. ` +
        'Run `node scripts/version.mjs bump <patch|minor|major> "summary"`.'
    );
  }
  entries.forEach((entry, index) => {
    const label = `Changelog entry ${entry.version ?? `#${index}`}`;
    if (!parseSemver(entry.version)) errors.push(`${label}: invalid version.`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(entry.date ?? '')) errors.push(`${label}: date must be YYYY-MM-DD.`);
    if (!entry.summary?.trim()) errors.push(`${label}: summary is empty.`);
    if (!Array.isArray(entry.highlights) || entry.highlights.length === 0) {
      errors.push(`${label}: needs at least one highlight.`);
    }
    const text = [entry.summary, ...(entry.highlights ?? [])].join(' ');
    if (text.includes('TODO')) errors.push(`${label}: replace the TODO placeholder with a real description.`);
    const next = entries[index + 1];
    if (next && parseSemver(entry.version) && parseSemver(next.version) && compareSemver(entry.version, next.version) <= 0) {
      errors.push(`${label}: versions must be strictly descending (${entry.version} after ${next.version}).`);
    }
  });
  return errors;
}

function readBaseVersion(baseRef) {
  try {
    const text = execFileSync('git', ['show', `${baseRef}:package.json`], { cwd: ROOT, encoding: 'utf8' });
    return readPackageVersion(text);
  } catch (error) {
    throw new Error(`Could not read package.json at ${baseRef}: ${error.message}`);
  }
}

async function commandCheck(args) {
  const packageVersion = readPackageVersion();
  const entries = await loadChangelog();
  const errors = validateChangelog(entries, packageVersion);

  const expectedMd = renderChangelogMarkdown(entries);
  const actualMd = fs.existsSync(CHANGELOG_MD_PATH) ? fs.readFileSync(CHANGELOG_MD_PATH, 'utf8') : '';
  if (actualMd !== expectedMd) {
    errors.push('CHANGELOG.md is out of date. Run `node scripts/version.mjs changelog`.');
  }

  const baseIndex = args.indexOf('--base');
  if (baseIndex !== -1) {
    const baseRef = args[baseIndex + 1];
    const baseVersion = readBaseVersion(baseRef);
    if (compareSemver(packageVersion, baseVersion) <= 0) {
      errors.push(
        `Version was not bumped: ${packageVersion} on this branch vs ${baseVersion} on ${baseRef}. ` +
          'Every change merged to main needs a new version.'
      );
    } else {
      console.log(`Version bump OK: ${baseVersion} → ${packageVersion}`);
    }
  }

  if (errors.length) {
    for (const message of errors) console.error(`✗ ${message}`);
    process.exit(1);
  }
  console.log(`✓ Version ${packageVersion} is consistent (package.json, changelog.ts, CHANGELOG.md).`);
}

async function commandChangelog() {
  const entries = await loadChangelog();
  fs.writeFileSync(CHANGELOG_MD_PATH, renderChangelogMarkdown(entries));
  console.log(`Wrote CHANGELOG.md (${entries.length} releases).`);
}

async function commandBump(args) {
  const [level, ...summaryParts] = args;
  const summary = summaryParts.join(' ').trim();
  if (!summary) throw new Error('Usage: node scripts/version.mjs bump <patch|minor|major> "Summary of the change"');

  const pkgText = fs.readFileSync(PKG_PATH, 'utf8');
  const current = readPackageVersion(pkgText);
  const next = bumpSemver(current, level);

  const entries = await loadChangelog();
  const channel = entries[0]?.channel ?? 'Beta';
  const tsText = fs.readFileSync(CHANGELOG_TS_PATH, 'utf8');
  if (!tsText.includes(ARRAY_ANCHOR)) throw new Error(`Could not find "${ARRAY_ANCHOR}" in changelog.ts`);
  const block = [
    ARRAY_ANCHOR,
    '  {',
    `    version: '${next}',`,
    `    channel: '${channel}',`,
    `    date: '${todayAthens()}',`,
    `    summary: '${summary.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}',`,
    '    highlights: [',
    `      '${PLACEHOLDER}',`,
    '    ],',
    '  },',
  ].join('\n');
  fs.writeFileSync(CHANGELOG_TS_PATH, tsText.replace(ARRAY_ANCHOR, block));
  fs.writeFileSync(PKG_PATH, pkgText.replace(`"version": "${current}"`, `"version": "${next}"`));
  await commandChangelog();
  console.log(`Bumped ${current} → ${next}. Now edit the highlights in src/config/changelog.ts, then run:`);
  console.log('  node scripts/version.mjs changelog && node scripts/version.mjs check');
}

const isDirectRun = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isDirectRun) {
  const [command, ...args] = process.argv.slice(2);
  const commands = { bump: commandBump, check: commandCheck, changelog: commandChangelog };
  if (!commands[command]) {
    console.error('Usage: node scripts/version.mjs <bump|check|changelog> …  (see docs/VERSIONING.md)');
    process.exit(1);
  }
  commands[command](args).catch((error) => {
    console.error(`✗ ${error.message}`);
    process.exit(1);
  });
}
