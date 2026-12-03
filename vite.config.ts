import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';

const pkgPath = path.resolve(process.cwd(), 'package.json');
const pkgJson = JSON.parse(fs.readFileSync(pkgPath, 'utf-8')) as { version?: string };

// Build time of this bundle. Previously derived from package.json's mtime, which did not
// change between AI Studio publishes, so About/diagnostics showed a stale build time and
// build ID. Override with BUILD_TIMESTAMP_ISO for reproducible builds.
const BUILD_TIMESTAMP_ISO = process.env.BUILD_TIMESTAMP_ISO || new Date().toISOString();
const BUILD_VERSION = pkgJson.version || '0.1.0';
const BUILD_RELEASE_CHANNEL = 'Beta';
const BUILD_ID = `yille-${BUILD_VERSION}-${crypto
  .createHash('sha256')
  .update(`${BUILD_VERSION}:${BUILD_TIMESTAMP_ISO}`)
  .digest('hex')
  .slice(0, 8)}`;

export default defineConfig(() => {
  return {
    plugins: [react(), tailwindcss()],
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

