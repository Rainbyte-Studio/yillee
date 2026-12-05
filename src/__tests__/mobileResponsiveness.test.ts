import fs from 'fs';
import path from 'path';
import { describe, expect, it } from 'vitest';

// Static guards for mobile/tablet layout regressions (iOS input zoom, clipped modals,
// tables without horizontal scroll, mobile navigation parity).

const root = process.cwd();
const read = (rel: string) => fs.readFileSync(path.join(root, rel), 'utf8');
const css = read('src/index.css');
const html = read('index.html');
const app = read('src/App.tsx');

const tsxFiles = [
  'src/App.tsx',
  ...fs
    .readdirSync(path.join(root, 'src/components'))
    .filter((f) => f.endsWith('.tsx'))
    .map((f) => `src/components/${f}`),
];

function braceDepthAt(source: string, index: number): number {
  let depth = 0;
  for (let i = 0; i < index; i += 1) {
    if (source[i] === '{') depth += 1;
    else if (source[i] === '}') depth -= 1;
  }
  return depth;
}

describe('iOS Safari input zoom', () => {
  it('keeps pinch-zoom available (no maximum-scale or user-scalable=no)', () => {
    const viewport = html.match(/<meta name="viewport" content="([^"]+)"/)?.[1] ?? '';
    expect(viewport).toContain('width=device-width');
    expect(viewport).not.toMatch(/maximum-scale|user-scalable\s*=\s*(no|0)/i);
  });

  it('sets form controls to 16px on touch and narrow screens, outside any cascade layer', () => {
    const start = css.indexOf('@media (pointer: coarse), (max-width: 767px)');
    expect(start).toBeGreaterThan(-1);
    // Unlayered so it beats Tailwind's layered text-xs / text-sm utilities on inputs.
    expect(braceDepthAt(css, start)).toBe(0);
    const block = css.slice(start, css.indexOf('}\n}', start));
    expect(block).toMatch(/select,\s*textarea\s*\{\s*font-size:\s*16px;/);
    expect(block).toContain('input:not([type=\'checkbox\'])');
  });

  it('does not set an inline font-size on form controls', () => {
    for (const file of tsxFiles) {
      expect(read(file)).not.toMatch(/<(input|select|textarea)[^>]*style=\{\{[^}]*fontSize/);
    }
  });
});

describe('modals on short and mobile viewports', () => {
  it('centered modal overlays scroll instead of clipping tall content', () => {
    const offenders: string[] = [];
    for (const file of tsxFiles) {
      read(file)
        .split('\n')
        .forEach((line, i) => {
          if (/fixed inset-0/.test(line) && /items-center/.test(line) && /justify-center/.test(line)) {
            if (!/overflow-y-auto/.test(line)) offenders.push(`${file}:${i + 1}`);
          }
        });
    }
    expect(offenders).toEqual([]);
  });

  it('caps modal heights with dynamic viewport units (iOS toolbars)', () => {
    for (const file of tsxFiles) {
      expect(read(file)).not.toMatch(/max-h-\[[^\]]*\d+vh/);
    }
  });
});

describe('tables on narrow screens', () => {
  it('every table sits inside a horizontally scrollable container', () => {
    const offenders: string[] = [];
    for (const file of tsxFiles) {
      const lines = read(file).split('\n');
      lines.forEach((line, i) => {
        if (!/<table[\s>]/.test(line)) return;
        const context = lines.slice(Math.max(0, i - 4), i + 1).join('\n');
        if (!/overflow-x-auto/.test(context)) offenders.push(`${file}:${i + 1}`);
      });
    }
    expect(offenders).toEqual([]);
  });
});

describe('mobile navigation drawer', () => {
  const drawer = app.slice(
    app.indexOf('{/* Mobile Navigation Drawer */}'),
    app.indexOf('{/* Main Content Area */}')
  );

  it('lets members with several workspaces switch workspace on mobile', () => {
    expect(drawer).toContain('role="group" aria-label="Switch workspace"');
    expect(drawer).toContain('selectWorkspace(m.workspaceId)');
  });

  it('exposes help, version and operator actions that the desktop sidebar has', () => {
    expect(drawer).toContain("navigateToPublicRoute('support')");
    expect(drawer).toContain('v{APP_VERSION}');
    expect(drawer).toContain('operatorStatus?.authorized');
    expect(drawer).toContain("switchSurface('client_portal')");
  });

  it('moves workspace search to its own row on phones', () => {
    expect(app).toContain('order-last basis-full sm:order-none sm:basis-auto sm:flex-1 sm:max-w-md');
  });
});
