import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import express from 'express';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import {
  classifyBackendFirestoreError,
  createSecurityHeadersMiddleware,
  createSpaRouter,
  resolveServerPort,
} from '../../server';
import {
  FirestoreOperationError,
  toUserSafeFirestoreMessage,
} from '../domain/firestoreErrors';

describe('production SPA router', () => {
  let server: Server;
  let baseUrl: string;
  let distDir: string;

  beforeAll(async () => {
    distDir = fs.mkdtempSync(path.join(os.tmpdir(), 'yillee-dist-'));
    fs.mkdirSync(path.join(distDir, 'assets'));
    fs.writeFileSync(path.join(distDir, 'index.html'), '<div id="root"></div>');
    fs.writeFileSync(path.join(distDir, 'assets', 'app.js'), 'console.log(1)');

    const app = express();
    app.disable('x-powered-by');
    app.use(createSecurityHeadersMiddleware({}));
    app.use(createSpaRouter(distDir));
    await new Promise<void>((resolve) => {
      server = app.listen(0, '127.0.0.1', () => resolve());
    });
    baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });

  afterAll(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    fs.rmSync(distDir, { recursive: true, force: true });
  });

  it.each(['/', '/privacy', '/terms', '/support', '/clients', '/settings/profile', '/billing/expenses'])(
    'serves index.html for deep link %s',
    async (route) => {
      const res = await fetch(`${baseUrl}${route}`);
      expect(res.status).toBe(200);
      expect(await res.text()).toContain('id="root"');
    }
  );

  it('serves existing static assets', async () => {
    const res = await fetch(`${baseUrl}/assets/app.js`);
    expect(res.status).toBe(200);
    expect(await res.text()).toBe('console.log(1)');
  });

  it('returns 404 for missing assets instead of index.html', async () => {
    const res = await fetch(`${baseUrl}/assets/missing.js`);
    expect(res.status).toBe(404);
  });

  it('returns JSON 404 for unknown API routes', async () => {
    const getRes = await fetch(`${baseUrl}/api/does-not-exist`);
    expect(getRes.status).toBe(404);
    expect(await getRes.json()).toEqual({ code: 'NOT_FOUND' });
    const postRes = await fetch(`${baseUrl}/api/does-not-exist`, { method: 'POST' });
    expect(postRes.status).toBe(404);
  });

  it('sends baseline security headers and hides X-Powered-By', async () => {
    const res = await fetch(`${baseUrl}/privacy`);
    expect(res.headers.get('content-security-policy')).toBe("frame-ancestors 'self'");
    expect(res.headers.get('x-content-type-options')).toBe('nosniff');
    expect(res.headers.get('referrer-policy')).toBe('strict-origin-when-cross-origin');
    expect(res.headers.get('strict-transport-security')).toContain('max-age=');
    expect(res.headers.get('x-powered-by')).toBeNull();
  });
});

describe('security headers configuration', () => {
  it('appends FRAME_ANCESTORS origins', () => {
    const headers: Record<string, string> = {};
    const res = { setHeader: (k: string, v: string) => (headers[k] = v) } as unknown as express.Response;
    createSecurityHeadersMiddleware({ FRAME_ANCESTORS: 'https://aistudio.google.com' })(
      {} as express.Request,
      res,
      () => undefined
    );
    expect(headers['Content-Security-Policy']).toBe("frame-ancestors 'self' https://aistudio.google.com");
  });
});

describe('resolveServerPort', () => {
  it('uses PORT when valid and falls back to 3000', () => {
    expect(resolveServerPort('8080')).toBe(8080);
    expect(resolveServerPort(undefined)).toBe(3000);
    expect(resolveServerPort('abc')).toBe(3000);
    expect(resolveServerPort('0')).toBe(3000);
    expect(resolveServerPort('70000')).toBe(3000);
  });
});

describe('classifyBackendFirestoreError client-safe output', () => {
  const config = { projectId: 'secret-project-123', firestoreDatabaseId: 'named-db-456' };

  it.each([
    [{ code: 16, message: 'UNAUTHENTICATED' }, 'BACKEND_ADC_CREDENTIALS_MISSING'],
    [{ code: 5, message: 'NOT_FOUND' }, 'BACKEND_MISCONFIGURED_TARGET'],
    [{ code: 7, message: 'PERMISSION_DENIED' }, 'BACKEND_IAM_PERMISSION_DENIED'],
    [new Error('boom'), 'INTERNAL_SERVER_ERROR'],
  ])('never exposes project, database or IAM details (%#)', (err, expectedCode) => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const result = classifyBackendFirestoreError(err, config, 'Test feature');
    expect(result.code).toBe(expectedCode);
    expect(result.error).not.toContain('secret-project-123');
    expect(result.error).not.toContain('named-db-456');
    expect(result.error).not.toMatch(/roles\/|service account|Cloud Run/i);
    // Detail is kept for operators in server logs.
    expect(spy).toHaveBeenCalled();
    spy.mockRestore();
  });
});

describe('toUserSafeFirestoreMessage', () => {
  it('maps Firestore codes to friendly messages', () => {
    expect(toUserSafeFirestoreMessage({ code: 'permission-denied', message: 'Missing or insufficient permissions.' })).toBe(
      'You do not have permission to perform this action.'
    );
    expect(toUserSafeFirestoreMessage({ code: 'firestore/unavailable' })).toMatch(/Connection problem/);
  });

  it('keeps domain validation messages as-is', () => {
    expect(toUserSafeFirestoreMessage(new Error('A timer is already running.'))).toBe('A timer is already running.');
  });

  it('uses a generic message for internal Firestore codes', () => {
    const err = Object.assign(new Error('internal stack detail'), { code: 'internal' });
    expect(toUserSafeFirestoreMessage(err)).toBe('Something went wrong. Please try again.');
  });

  it('FirestoreOperationError carries code without identity data', () => {
    const e = new FirestoreOperationError('msg', 'permission-denied', 'update', 'workspaces/ws_1/leads/l1');
    expect(e.code).toBe('permission-denied');
    expect(JSON.stringify({ ...e, message: e.message })).not.toMatch(/@|email|uid/i);
  });
});

describe('normalizeStudioSignupMode', () => {
  it('accepts only invite, waitlist and open (case-insensitive)', async () => {
    const { normalizeStudioSignupMode } = await import('../server/studioSignupService');
    expect(normalizeStudioSignupMode('invite')).toBe('invite');
    expect(normalizeStudioSignupMode(' WAITLIST ')).toBe('waitlist');
    expect(normalizeStudioSignupMode('Open')).toBe('open');
    expect(normalizeStudioSignupMode('public')).toBeNull();
    expect(normalizeStudioSignupMode(undefined)).toBeNull();
  });
});

describe('resolveServerCanonicalAppOrigin', () => {
  it('prefers PUBLIC_APP_URL, ignores auto-assigned run.app APP_URL, and falls back to the official domain', async () => {
    const { resolveServerCanonicalAppOrigin, isAutoAssignedRunAppOrigin } = await import('../server/studioInvitationService');
    expect(resolveServerCanonicalAppOrigin({})).toBe('https://app.yillee.com');
    expect(resolveServerCanonicalAppOrigin({ APP_URL: 'https://yillee-863803713738.us-west1.run.app' })).toBe(
      'https://app.yillee.com'
    );
    expect(resolveServerCanonicalAppOrigin({ APP_URL: 'https://staging.yillee.com/' })).toBe('https://staging.yillee.com');
    expect(
      resolveServerCanonicalAppOrigin({
        PUBLIC_APP_URL: 'https://app.example.com',
        APP_URL: 'https://staging.yillee.com',
      })
    ).toBe('https://app.example.com');
    expect(resolveServerCanonicalAppOrigin({ APP_URL: 'not a url' })).toBe('https://app.yillee.com');
    expect(isAutoAssignedRunAppOrigin('https://x-123.us-west1.run.app')).toBe(true);
    expect(isAutoAssignedRunAppOrigin('https://app.yillee.com')).toBe(false);
  });
});
