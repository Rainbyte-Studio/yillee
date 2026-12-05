import fs from 'fs';
import path from 'path';
import { describe, expect, it } from 'vitest';

const root = process.cwd();
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');

describe('app icons and favicon', () => {
  const linked = ['/favicon.ico', '/favicon.svg', '/apple-touch-icon.png', '/site.webmanifest'];

  it.each(linked)('index.html links %s and the file exists in public/', (href) => {
    expect(html).toContain(`href="${href}"`);
    expect(fs.existsSync(path.join(root, 'public', href))).toBe(true);
  });

  it('web manifest icons exist and include a maskable icon', () => {
    const manifest = JSON.parse(fs.readFileSync(path.join(root, 'public', 'site.webmanifest'), 'utf8'));
    expect(manifest.name).toBe('Yillee');
    for (const icon of manifest.icons) {
      expect(fs.existsSync(path.join(root, 'public', icon.src))).toBe(true);
    }
    expect(manifest.icons.some((i: { purpose?: string }) => i.purpose === 'maskable')).toBe(true);
  });

  it('SVG favicon switches between black and white icon with the colour scheme', () => {
    const svg = fs.readFileSync(path.join(root, 'public', 'favicon.svg'), 'utf8');
    expect(svg).toContain('prefers-color-scheme:dark');
    expect(svg).not.toMatch(/<script/i);
  });
});
