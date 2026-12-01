import type { NextFunction, Request, Response } from 'express';

/**
 * Minimal fixed-window rate limiter (in-memory, per server instance).
 *
 * Cloud Run may run several instances, so limits are best-effort per instance;
 * they are meant to blunt scripted abuse of public endpoints (invitation token
 * guessing, waitlist spam, bulk workspace creation), not to meter normal use.
 */
export interface RateLimitRule {
  /** Bucket name, used in the key and in logs. */
  name: string;
  windowMs: number;
  max: number;
}

interface Counter {
  count: number;
  resetAt: number;
}

export class FixedWindowRateLimiter {
  private readonly counters = new Map<string, Counter>();
  private lastSweep = 0;
  private readonly now: () => number;

  // Plain constructor assignment: `node server.ts` runs TypeScript in strip-only mode,
  // which rejects parameter properties.
  constructor(now: () => number = Date.now) {
    this.now = now;
  }

  /** Records one hit; returns whether it is allowed and seconds until the window resets. */
  hit(rule: RateLimitRule, key: string): { allowed: boolean; retryAfterSec: number; remaining: number } {
    const nowMs = this.now();
    this.sweep(nowMs);
    const counterKey = `${rule.name}:${key}`;
    let counter = this.counters.get(counterKey);
    if (!counter || counter.resetAt <= nowMs) {
      counter = { count: 0, resetAt: nowMs + rule.windowMs };
      this.counters.set(counterKey, counter);
    }
    counter.count += 1;
    const retryAfterSec = Math.max(1, Math.ceil((counter.resetAt - nowMs) / 1000));
    return {
      allowed: counter.count <= rule.max,
      retryAfterSec,
      remaining: Math.max(0, rule.max - counter.count),
    };
  }

  /** Drops expired counters at most once a minute so memory stays bounded. */
  private sweep(nowMs: number) {
    if (nowMs - this.lastSweep < 60_000) return;
    this.lastSweep = nowMs;
    for (const [key, counter] of this.counters) {
      if (counter.resetAt <= nowMs) this.counters.delete(key);
    }
  }
}

/** Client key: the proxy-resolved IP (`trust proxy` is configured in startServer). */
export function clientKeyFromRequest(req: Request): string {
  return (req.ip || req.socket?.remoteAddress || 'unknown').replace(/^::ffff:/, '');
}

export function createRateLimitMiddleware(
  limiter: FixedWindowRateLimiter,
  rule: RateLimitRule,
  keyFn: (req: Request) => string = clientKeyFromRequest
) {
  return (req: Request, res: Response, next: NextFunction) => {
    const result = limiter.hit(rule, keyFn(req));
    if (result.allowed) {
      next();
      return;
    }
    res.setHeader('Retry-After', String(result.retryAfterSec));
    res.status(429).json({
      code: 'RATE_LIMITED',
      error: 'Too many requests. Please wait a moment and try again.',
    });
  };
}

/** Limits applied to the public API. Generous enough not to affect normal studio use. */
export const API_RATE_LIMITS = {
  /** Every /api request. */
  global: { name: 'api', windowMs: 60_000, max: 300 },
  /** Invitation preview/redeem (token guessing surface). */
  invitations: { name: 'invitations', windowMs: 60_000, max: 20 },
  /** Waitlist requests. */
  waitlist: { name: 'waitlist', windowMs: 10 * 60_000, max: 5 },
  /** Workspace creation. */
  workspaceCreate: { name: 'workspace-create', windowMs: 60 * 60_000, max: 10 },
  /** Inbound inquiry webhook. */
  webhook: { name: 'webhook', windowMs: 60_000, max: 60 },
} satisfies Record<string, RateLimitRule>;

/**
 * Number of trusted reverse-proxy hops in front of the app (Google Front End on Cloud Run = 1).
 * Override with TRUST_PROXY_HOPS if the deployment adds another proxy layer.
 */
export function resolveTrustProxyHops(env: NodeJS.ProcessEnv = process.env): number {
  const parsed = Number(env.TRUST_PROXY_HOPS);
  return Number.isInteger(parsed) && parsed >= 0 && parsed <= 5 ? parsed : 1;
}
