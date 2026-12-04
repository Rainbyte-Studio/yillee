import fs from 'node:fs';
import path from 'node:path';

export interface ServerVersionInfo {
  version: string;
  channel: string;
  buildId: string | null;
  commit: string | null;
  builtAt: string | null;
}

function readJson(filePath: string): Record<string, unknown> | null {
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf8')) as Record<string, unknown>;
  } catch {
    return null;
  }
}

function asString(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value : null;
}

/**
 * Version of the running deployment. Prefers dist/version.json (written by the Vite build,
 * so it describes the bundle actually being served) and falls back to package.json in dev.
 * Contains no secrets or user data; safe to expose publicly.
 */
export function readServerVersionInfo(
  rootDir: string = process.cwd(),
  useBuildManifest = true
): ServerVersionInfo {
  // In dev the dist folder may hold an older build, so only package.json is trusted there.
  const manifest = useBuildManifest ? readJson(path.join(rootDir, 'dist', 'version.json')) : null;
  const pkg = readJson(path.join(rootDir, 'package.json'));
  return {
    version: asString(manifest?.version) ?? asString(pkg?.version) ?? '0.0.0',
    channel: asString(manifest?.channel) ?? 'Beta',
    buildId: asString(manifest?.buildId),
    commit: asString(manifest?.commit),
    builtAt: asString(manifest?.builtAt),
  };
}
