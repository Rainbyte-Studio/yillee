import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { YILLE_APP_META } from '../config/appMeta';
import { YILLE_CHANGELOG } from '../config/changelog';
import { readServerVersionInfo } from '../server/versionInfo';

const SCRIPT_PATH = path.join(process.cwd(), 'scripts', 'version.mjs');
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const loadTool = async (): Promise<any> => import(SCRIPT_PATH as string);

const entry = (version: string, extra: Record<string, unknown> = {}) => ({
  version,
  channel: 'Beta',
  date: '2026-12-04',
  summary: 'Summary',
  highlights: ['Highlight'],
  ...extra,
});

describe('Versioning tool (scripts/version.mjs)', () => {
  it('compares and bumps semantic versions', async () => {
    const tool = await loadTool();
    expect(tool.compareSemver('0.10.0', '0.9.9')).toBe(1);
    expect(tool.compareSemver('1.0.0', '1.0.0')).toBe(0);
    expect(tool.compareSemver('0.3.0', '0.3.1')).toBe(-1);
    expect(tool.bumpSemver('0.3.1', 'patch')).toBe('0.3.2');
    expect(tool.bumpSemver('0.3.1', 'minor')).toBe('0.4.0');
    expect(tool.bumpSemver('0.3.1', 'major')).toBe('1.0.0');
    expect(() => tool.bumpSemver('0.3.1', 'huge')).toThrow();
    expect(tool.parseSemver('v1.2.3')).toBeNull();
  });

  it('rejects a changelog that does not match package.json', async () => {
    const tool = await loadTool();
    const errors: string[] = tool.validateChangelog([entry('0.3.0')], '0.3.1');
    expect(errors.join(' ')).toContain('package.json is 0.3.1');
  });

  it('rejects TODO placeholders, bad dates and non-descending versions', async () => {
    const tool = await loadTool();
    const errors: string[] = tool.validateChangelog(
      [
        entry('0.3.1', { highlights: ['TODO: describe this change for users'] }),
        entry('0.3.1', { date: '04/12/2026' }),
      ],
      '0.3.1'
    );
    const text = errors.join(' ');
    expect(text).toContain('TODO');
    expect(text).toContain('YYYY-MM-DD');
    expect(text).toContain('strictly descending');
  });

  it('accepts a valid changelog', async () => {
    const tool = await loadTool();
    expect(tool.validateChangelog([entry('0.3.1'), entry('0.3.0')], '0.3.1')).toEqual([]);
  });

  it('keeps package.json, changelog.ts, CHANGELOG.md and the app version in sync', () => {
    const output = execFileSync(process.execPath, [SCRIPT_PATH, 'check'], { encoding: 'utf8' });
    expect(output).toContain('is consistent');
    const packageVersion = JSON.parse(fs.readFileSync(path.join(process.cwd(), 'package.json'), 'utf8')).version;
    expect(YILLE_CHANGELOG[0].version).toBe(packageVersion);
    expect(YILLE_APP_META.version).toBe(packageVersion);
  });
});

describe('Server version info (GET /api/version)', () => {
  it('prefers the build manifest and falls back to package.json', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'yillee-version-'));
    fs.writeFileSync(path.join(dir, 'package.json'), JSON.stringify({ version: '9.9.9' }));
    expect(readServerVersionInfo(dir)).toMatchObject({ version: '9.9.9', buildId: null, commit: null });

    fs.mkdirSync(path.join(dir, 'dist'));
    fs.writeFileSync(
      path.join(dir, 'dist', 'version.json'),
      JSON.stringify({ version: '9.9.10', buildId: 'yillee-9.9.10+abc1234', commit: 'abc1234', builtAt: '2026-12-04T05:00:00.000Z' })
    );
    expect(readServerVersionInfo(dir)).toEqual({
      version: '9.9.10',
      channel: 'Beta',
      buildId: 'yillee-9.9.10+abc1234',
      commit: 'abc1234',
      builtAt: '2026-12-04T05:00:00.000Z',
    });
    // Dev servers ignore a possibly stale dist manifest.
    expect(readServerVersionInfo(dir, false).version).toBe('9.9.9');
  });
});
