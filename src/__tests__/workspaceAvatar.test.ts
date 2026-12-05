import fs from 'fs';
import path from 'path';
import { describe, expect, it } from 'vitest';
import {
  WORKSPACE_AVATAR_MAX_CHARS,
  WorkspaceAvatarError,
  computeCenterSquareCrop,
  isValidWorkspaceLogoImage,
  validateWorkspaceAvatarSource,
} from '../lib/workspaceAvatar';

const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

describe('workspace avatar image validation', () => {
  it('accepts small PNG, JPEG and WebP data URLs', () => {
    expect(isValidWorkspaceLogoImage(PNG)).toBe(true);
    expect(isValidWorkspaceLogoImage('data:image/jpeg;base64,/9j/4AAQ')).toBe(true);
    expect(isValidWorkspaceLogoImage('data:image/webp;base64,UklGRg==')).toBe(true);
  });

  it.each([
    ['SVG (could carry script)', 'data:image/svg+xml;base64,PHN2Zy8+'],
    ['remote URL', 'https://example.com/logo.png'],
    ['javascript URL', 'javascript:alert(1)'],
    ['non-base64 payload', 'data:image/png;base64,<script>'],
    ['oversized', 'data:image/png;base64,' + 'A'.repeat(WORKSPACE_AVATAR_MAX_CHARS)],
    ['non-string', 42],
  ])('rejects %s', (_label, value) => {
    expect(isValidWorkspaceLogoImage(value)).toBe(false);
  });

  it('matches the limits enforced by firestore.rules', () => {
    const rules = fs.readFileSync(path.join(process.cwd(), 'firestore.rules'), 'utf8');
    expect(rules).toContain(`value.size() <= ${WORKSPACE_AVATAR_MAX_CHARS}`);
    expect(rules).toContain("'^data:image/(png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$'");
    expect(rules).toMatch(/affectedKeys\(\)\.hasOnly\(\['name', 'slug', 'logoText', 'logoImage'/);
  });

  it('validates the source file type and size before resizing', () => {
    expect(() => validateWorkspaceAvatarSource({ type: 'image/png', size: 1000 })).not.toThrow();
    expect(() => validateWorkspaceAvatarSource({ type: 'image/svg+xml', size: 100 })).toThrow(WorkspaceAvatarError);
    expect(() => validateWorkspaceAvatarSource({ type: 'image/gif', size: 100 })).toThrow(WorkspaceAvatarError);
    expect(() => validateWorkspaceAvatarSource({ type: 'image/jpeg', size: 9 * 1024 * 1024 })).toThrow(WorkspaceAvatarError);
  });

  it('crops to a centred square', () => {
    expect(computeCenterSquareCrop(400, 200)).toEqual({ sx: 100, sy: 0, side: 200 });
    expect(computeCenterSquareCrop(200, 500)).toEqual({ sx: 0, sy: 150, side: 200 });
    expect(computeCenterSquareCrop(128, 128)).toEqual({ sx: 0, sy: 0, side: 128 });
  });
});

describe('sidebar menus close on outside click and Escape', () => {
  const app = fs.readFileSync(path.join(process.cwd(), 'src/App.tsx'), 'utf8');
  const hook = fs.readFileSync(path.join(process.cwd(), 'src/lib/useDismissOnOutside.ts'), 'utf8');

  it('workspace and help menus use the dismiss hook on their containers', () => {
    expect(app).toContain('useDismissOnOutside(workspaceMenuRef, workspaceDropdownOpen, closeWorkspaceMenu)');
    expect(app).toContain('useDismissOnOutside(helpMenuRef, helpMenuOpen, closeHelpMenu)');
    expect(app).toContain('ref={workspaceMenuRef}');
    expect(app).toContain('ref={helpMenuRef}');
  });

  it('the hook listens for pointerdown outside and Escape', () => {
    expect(hook).toContain("addEventListener('pointerdown'");
    expect(hook).toContain("e.key === 'Escape'");
    expect(hook).toContain('!container.contains(e.target)');
  });
});
