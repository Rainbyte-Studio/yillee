import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import {execFileSync} from 'child_process';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import {defineConfig, type Plugin} from 'vite';

const pkgPath = path.resolve(process.cwd(), 'package.json');
const pkgJson = JSON.parse(fs.readFileSync(pkgPath, 'utf-8')) as { version?: string };

// Build time of this bundle. Previously derived from package.json's mtime, which did not
// change between AI Studio publishes, so About/diagnostics showed a stale build time and
// build ID. Override with BUILD_TIMESTAMP_ISO for reproducible builds.
const BUILD_TIMESTAMP_ISO = process.env.BUILD_TIMESTAMP_ISO || new Date().toISOString();
const BUILD_VERSION = pkgJson.version || '0.0.0';
const BUILD_RELEASE_CHANNEL = 'Beta';

// Short git commit of the build, when available (CI, local clones). AI Studio builds may
// not include git metadata; BUILD_GIT_SHA can be set explicitly instead.
function resolveGitCommit(): string {
  if (process.env.BUILD_GIT_SHA) return process.env.BUILD_GIT_SHA.slice(0, 7);
  try {
    return execFileSync('git', ['rev-parse', '--short=7', 'HEAD'], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
  } catch {
    return '';
  }
}
const BUILD_GIT_COMMIT = resolveGitCommit();

// Build ID: version + commit when known, otherwise version + hash of the build time.
const BUILD_ID = BUILD_GIT_COMMIT
  ? `yillee-${BUILD_VERSION}+${BUILD_GIT_COMMIT}`
  : `yillee-${BUILD_VERSION}+${crypto
      .createHash('sha256')
      .update(`${BUILD_VERSION}:${BUILD_TIMESTAMP_ISO}`)
      .digest('hex')
      .slice(0, 7)}`;

// Emits dist/version.json, read by GET /api/version to confirm what is deployed.
function versionManifestPlugin(): Plugin {
  return {
    name: 'yillee-version-manifest',
    apply: 'build',
    generateBundle() {
      this.emitFile({
        type: 'asset',
        fileName: 'version.json',
        source: `${JSON.stringify(
          {
            version: BUILD_VERSION,
            channel: BUILD_RELEASE_CHANNEL,
            buildId: BUILD_ID,
            commit: BUILD_GIT_COMMIT || null,
            builtAt: BUILD_TIMESTAMP_ISO,
          },
          null,
          2
        )}\n`,
      });
    },
  };
}

export default defineConfig(() => {
  return {
    plugins: [react(), tailwindcss(), versionManifestPlugin()],
    define: {
      __YILLE_APP_VERSION__: JSON.stringify(BUILD_VERSION),
      __YILLE_RELEASE_CHANNEL__: JSON.stringify(BUILD_RELEASE_CHANNEL),
      __YILLE_BUILD_ID__: JSON.stringify(BUILD_ID),
      __YILLE_BUILD_TIMESTAMP__: JSON.stringify(BUILD_TIMESTAMP_ISO),
      __YILLE_APP_URL__: JSON.stringify(process.env.APP_URL || ''),
    },
    build: {
      rolldownOptions: {
        output: {
          // Long-lived vendor chunks: app deploys don't invalidate the cached Firebase/React code.
          advancedChunks: {
            groups: [
              { name: 'vendor-firebase', test: /node_modules[\\/](@firebase|firebase)[\\/]/ },
              { name: 'vendor-react', test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/ },
            ],
          },
        },
      },
    },
    resolve: {
      alias: {
        '@': path.resolve(process.cwd(), '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});

