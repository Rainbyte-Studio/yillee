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

describe('rate limiting', () => {
  it('FixedWindowRateLimiter allows up to max per window and resets afterwards', async () => {
    const { FixedWindowRateLimiter } = await import('../server/rateLimit');
    let now = 1_000_000;
    const limiter = new FixedWindowRateLimiter(() => now);
    const rule = { name: 't', windowMs: 10_000, max: 3 };
    expect([1, 2, 3].map(() => limiter.hit(rule, 'ip1').allowed)).toEqual([true, true, true]);
    const blocked = limiter.hit(rule, 'ip1');
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSec).toBe(10);
    expect(limiter.hit(rule, 'ip2').allowed).toBe(true);
    now += 10_001;
    expect(limiter.hit(rule, 'ip1').allowed).toBe(true);
  });

  it('resolveTrustProxyHops defaults to 1 and accepts small overrides', async () => {
    const { resolveTrustProxyHops } = await import('../server/rateLimit');
    expect(resolveTrustProxyHops({})).toBe(1);
    expect(resolveTrustProxyHops({ TRUST_PROXY_HOPS: '2' })).toBe(2);
    expect(resolveTrustProxyHops({ TRUST_PROXY_HOPS: '99' })).toBe(1);
  });

  it('API router returns 429 with Retry-After once the waitlist limit is exceeded', async () => {
    const { createInvitationApiRouter } = await import('../../server');
    const app = express();
    const fakeDb = {} as unknown as import('firebase-admin/firestore').Firestore;
    const rejectToken = async () => {
      throw new Error('not used');
    };
    app.use('/api', createInvitationApiRouter(fakeDb, undefined, rejectToken, {}));
    const srv = await new Promise<Server>((resolve) => {
      const s = app.listen(0, '127.0.0.1', () => resolve(s));
    });
    try {
      const url = `http://127.0.0.1:${(srv.address() as AddressInfo).port}/api/studio-signup/waitlist/join`;
      const statuses: number[] = [];
      for (let i = 0; i < 6; i++) {
        const res = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' });
        statuses.push(res.status);
        if (res.status === 429) {
          expect(res.headers.get('retry-after')).toBeTruthy();
          expect(await res.json()).toMatchObject({ code: 'RATE_LIMITED' });
        }
      }
      expect(statuses.slice(0, 5)).toEqual([401, 401, 401, 401, 401]);
      expect(statuses[5]).toBe(429);
    } finally {
      await new Promise<void>((resolve) => srv.close(() => resolve()));
    }
  });
});

describe('public studio signup mode', () => {
  const serve = async (stored: string | null, env: NodeJS.ProcessEnv = {}) => {
    const { createInvitationApiRouter } = await import('../../server');
    const app = express();
    const fakeDb = {
      doc: () => ({
        get: async () => ({ exists: stored !== null, data: () => ({ mode: stored }) }),
      }),
    } as unknown as import('firebase-admin/firestore').Firestore;
    const rejectToken = async () => {
      throw new Error('not used');
    };
    app.use('/api', createInvitationApiRouter(fakeDb, undefined, rejectToken, env));
    return new Promise<Server>((resolve) => {
      const s = app.listen(0, '127.0.0.1', () => resolve(s));
    });
  };
  const getMode = async (srv: Server) => {
    const res = await fetch(`http://127.0.0.1:${(srv.address() as AddressInfo).port}/api/studio-signup/mode`);
    return { status: res.status, body: await res.json() };
  };

  it('returns the stored mode without authentication, and nothing else', async () => {
    const srv = await serve('waitlist');
    try {
      const { status, body } = await getMode(srv);
      expect(status).toBe(200);
      expect(body).toEqual({ mode: 'waitlist' });
    } finally {
      await new Promise<void>((resolve) => srv.close(() => resolve()));
    }
  });

  it('defaults to invite when nothing is configured', async () => {
    const srv = await serve(null);
    try {
      expect((await getMode(srv)).body).toEqual({ mode: 'invite' });
    } finally {
      await new Promise<void>((resolve) => srv.close(() => resolve()));
    }
  });
});

describe('CSP report-only', () => {
  it('sends the report-only policy alongside the enforced frame-ancestors policy', async () => {
    const { CSP_REPORT_ONLY_POLICY } = await import('../../server');
    const headers: Record<string, string> = {};
    const res = { setHeader: (k: string, v: string) => (headers[k] = v) } as unknown as express.Response;
    createSecurityHeadersMiddleware({})({} as express.Request, res, () => undefined);
    expect(headers['Content-Security-Policy']).toBe("frame-ancestors 'self'");
    expect(headers['Content-Security-Policy-Report-Only']).toBe(CSP_REPORT_ONLY_POLICY);
    expect(CSP_REPORT_ONLY_POLICY).toContain("object-src 'none'");
    expect(CSP_REPORT_ONLY_POLICY).toContain('report-uri /api/csp-report');
  });

  it('accepts CSP reports and logs them without query strings', async () => {
    const { createInvitationApiRouter } = await import('../../server');
    const app = express();
    app.use('/api', createInvitationApiRouter({} as never, undefined, async () => { throw new Error('x'); }, {}));
    const srv = await new Promise<Server>((resolve) => {
      const s = app.listen(0, '127.0.0.1', () => resolve(s));
    });
    const spy = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    try {
      const res = await fetch(`http://127.0.0.1:${(srv.address() as AddressInfo).port}/api/csp-report`, {
        method: 'POST',
        headers: { 'content-type': 'application/csp-report' },
        body: JSON.stringify({
          'csp-report': {
            'document-uri': 'https://app.yillee.com/clients?token=secret',
            'blocked-uri': 'https://evil.example/x.js?y=1',
            'effective-directive': 'script-src-elem',
          },
        }),
      });
      expect(res.status).toBe(204);
      const logged = String(spy.mock.calls[0]?.[0] ?? '');
      expect(logged).toContain('script-src-elem');
      expect(logged).toContain('https://app.yillee.com/clients');
      expect(logged).not.toContain('secret');
    } finally {
      spy.mockRestore();
      await new Promise<void>((resolve) => srv.close(() => resolve()));
    }
  });
});

describe('App Check configuration', () => {
  it('initializes only on hostnames registered on the reCAPTCHA key', async () => {
    const { shouldInitializeAppCheck, APP_CHECK_RECAPTCHA_ENTERPRISE_SITE_KEY } = await import('../config/appCheck');
    expect(APP_CHECK_RECAPTCHA_ENTERPRISE_SITE_KEY).toMatch(/^6L[\w-]{38}$/);
    expect(shouldInitializeAppCheck('app.yillee.com')).toBe(true);
    expect(shouldInitializeAppCheck('APP.YILLEE.COM')).toBe(true);
    expect(shouldInitializeAppCheck('localhost')).toBe(true);
    expect(shouldInitializeAppCheck('ais-dev-abc123.run.app')).toBe(false);
    expect(shouldInitializeAppCheck('yillee-863803713738.us-west1.run.app')).toBe(false);
    expect(shouldInitializeAppCheck(undefined)).toBe(false);
  });
});
