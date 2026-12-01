import type { Firestore } from 'firebase-admin/firestore';
import {
  InvitationRedemptionError,
  isValidFirestoreId,
  type VerifiedCallerIdentity,
} from './invitationRedemptionService.ts';
import { isPlatformOperatorAuthorized, type VerifiedOperatorIdentity } from './studioInvitationService.ts';

/**
 * How new studios may join Yillee.
 * - `invite`: only via a studio invitation issued by a platform operator (default).
 * - `waitlist`: anyone signed in may request access; an operator approves each request.
 * - `open`: any verified account may create a studio workspace (owner limit still applies).
 */
export type StudioSignupMode = 'invite' | 'waitlist' | 'open';
export const STUDIO_SIGNUP_MODES: StudioSignupMode[] = ['invite', 'waitlist', 'open'];

export type StudioWaitlistStatus = 'pending' | 'approved' | 'declined';

export interface StudioWaitlistEntry {
  uid: string;
  email: string;
  displayName: string;
  studioName: string;
  website: string;
  message: string;
  status: StudioWaitlistStatus;
  createdAt: string;
  updatedAt: string;
  decidedAt?: string;
  decidedBy?: string;
}

/** Firestore locations (Admin SDK only; client access is denied by rules). */
export const STUDIO_SIGNUP_SETTINGS_PATH = 'platform_settings/studio_signup';
export const STUDIO_WAITLIST_COLLECTION = 'studio_waitlist';

type Caller = (VerifiedCallerIdentity & { platformOperatorClaim?: boolean }) | null | undefined;

export function normalizeStudioSignupMode(raw: unknown): StudioSignupMode | null {
  const value = String(raw ?? '').trim().toLowerCase();
  return (STUDIO_SIGNUP_MODES as string[]).includes(value) ? (value as StudioSignupMode) : null;
}

/**
 * Resolves the active signup mode: the operator-controlled Firestore setting wins,
 * then the `STUDIO_SIGNUP_MODE` environment variable, then `invite`.
 */
export async function getStudioSignupMode(
  db: Firestore,
  env: NodeJS.ProcessEnv = process.env
): Promise<StudioSignupMode> {
  const snap = await db.doc(STUDIO_SIGNUP_SETTINGS_PATH).get();
  const stored = snap.exists ? normalizeStudioSignupMode(snap.data()?.mode) : null;
  return stored ?? normalizeStudioSignupMode(env.STUDIO_SIGNUP_MODE) ?? 'invite';
}

function assertOperator(caller: Caller, env: NodeJS.ProcessEnv): asserts caller is VerifiedOperatorIdentity {
  if (!caller || !isValidFirestoreId(caller.uid)) {
    throw new InvitationRedemptionError(401, 'UNAUTHENTICATED', 'Please sign in to continue.');
  }
  if (!isPlatformOperatorAuthorized(caller as VerifiedOperatorIdentity, env).authorized) {
    throw new InvitationRedemptionError(403, 'NOT_PLATFORM_OPERATOR', 'Only platform operators can manage studio access.');
  }
}

export async function setStudioSignupMode(params: {
  db: Firestore;
  caller: Caller;
  mode: unknown;
  env?: NodeJS.ProcessEnv;
  serverNowMs?: number;
}): Promise<{ mode: StudioSignupMode }> {
  const { db, caller, env = process.env, serverNowMs = Date.now() } = params;
  assertOperator(caller, env);
  const mode = normalizeStudioSignupMode(params.mode);
  if (!mode) {
    throw new InvitationRedemptionError(400, 'INVALID_SIGNUP_MODE', 'Signup mode must be invite, waitlist or open.');
  }
  await db.doc(STUDIO_SIGNUP_SETTINGS_PATH).set({
    mode,
    updatedBy: caller.uid,
    updatedAt: new Date(serverNowMs).toISOString(),
  });
  return { mode };
}

function cleanText(value: unknown, max: number): string {
  return typeof value === 'string' ? value.trim().replace(/\s+/g, ' ').slice(0, max) : '';
}

function cleanWebsite(value: unknown): string {
  const raw = cleanText(value, 200);
  if (!raw) return '';
  const withScheme = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
  try {
    const url = new URL(withScheme);
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.toString().slice(0, 200) : '';
  } catch {
    return '';
  }
}

export async function getStudioWaitlistEntry(db: Firestore, uid: string): Promise<StudioWaitlistEntry | null> {
  if (!isValidFirestoreId(uid)) return null;
  const snap = await db.collection(STUDIO_WAITLIST_COLLECTION).doc(uid).get();
  return snap.exists ? (snap.data() as StudioWaitlistEntry) : null;
}

/**
 * Adds the signed-in, verified caller to the studio waitlist (one entry per account).
 * Only available while the signup mode is `waitlist`. A pending entry can be updated;
 * an approved or declined entry is returned unchanged.
 */
export async function joinStudioWaitlist(params: {
  db: Firestore;
  caller: Caller;
  studioName: unknown;
  website?: unknown;
  message?: unknown;
  env?: NodeJS.ProcessEnv;
  serverNowMs?: number;
}): Promise<{ entry: StudioWaitlistEntry; created: boolean }> {
  const { db, caller, env = process.env, serverNowMs = Date.now() } = params;
  if (!caller || !isValidFirestoreId(caller.uid) || !caller.email?.trim()) {
    throw new InvitationRedemptionError(401, 'UNAUTHENTICATED', 'Please sign in to continue.');
  }
  if (!caller.emailVerified) {
    throw new InvitationRedemptionError(403, 'EMAIL_NOT_VERIFIED', 'Please verify your email address first.');
  }
  const mode = await getStudioSignupMode(db, env);
  if (mode !== 'waitlist') {
    throw new InvitationRedemptionError(409, 'WAITLIST_CLOSED', 'The studio waitlist is not open right now.');
  }
  const studioName = cleanText(params.studioName, 120);
  if (studioName.length < 2) {
    throw new InvitationRedemptionError(400, 'INVALID_STUDIO_NAME', 'Please enter your studio or company name.');
  }
  const website = cleanWebsite(params.website);
  const message = cleanText(params.message, 500);
  const nowISO = new Date(serverNowMs).toISOString();
  const ref = db.collection(STUDIO_WAITLIST_COLLECTION).doc(caller.uid);

  return db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (snap.exists) {
      const existing = snap.data() as StudioWaitlistEntry;
      if (existing.status !== 'pending') {
        return { entry: existing, created: false };
      }
      const updated: StudioWaitlistEntry = { ...existing, studioName, website, message, updatedAt: nowISO };
      tx.set(ref, updated);
      return { entry: updated, created: false };
    }
    const entry: StudioWaitlistEntry = {
      uid: caller.uid,
      email: caller.email.trim().toLowerCase().slice(0, 254),
      displayName: cleanText(caller.displayName, 120),
      studioName,
      website,
      message,
      status: 'pending',
      createdAt: nowISO,
      updatedAt: nowISO,
    };
    tx.set(ref, entry);
    return { entry, created: true };
  });
}

export async function listStudioWaitlist(params: {
  db: Firestore;
  caller: Caller;
  env?: NodeJS.ProcessEnv;
}): Promise<{ mode: StudioSignupMode; entries: StudioWaitlistEntry[] }> {
  const { db, caller, env = process.env } = params;
  assertOperator(caller, env);
  const [mode, snap] = await Promise.all([
    getStudioSignupMode(db, env),
    db.collection(STUDIO_WAITLIST_COLLECTION).orderBy('createdAt', 'desc').limit(200).get(),
  ]);
  return { mode, entries: snap.docs.map((d) => d.data() as StudioWaitlistEntry) };
}

export async function decideStudioWaitlistEntry(params: {
  db: Firestore;
  caller: Caller;
  uid: unknown;
  decision: unknown;
  env?: NodeJS.ProcessEnv;
  serverNowMs?: number;
}): Promise<{ entry: StudioWaitlistEntry }> {
  const { db, caller, env = process.env, serverNowMs = Date.now() } = params;
  assertOperator(caller, env);
  const uid = String(params.uid ?? '').trim();
  if (!isValidFirestoreId(uid)) {
    throw new InvitationRedemptionError(400, 'INVALID_WAITLIST_ENTRY', 'Invalid waitlist entry.');
  }
  const decision = params.decision === 'approve' ? 'approved' : params.decision === 'decline' ? 'declined' : null;
  if (!decision) {
    throw new InvitationRedemptionError(400, 'INVALID_DECISION', 'Decision must be approve or decline.');
  }
  const ref = db.collection(STUDIO_WAITLIST_COLLECTION).doc(uid);
  const nowISO = new Date(serverNowMs).toISOString();
  return db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) {
      throw new InvitationRedemptionError(404, 'WAITLIST_ENTRY_NOT_FOUND', 'Waitlist entry not found.');
    }
    const entry: StudioWaitlistEntry = {
      ...(snap.data() as StudioWaitlistEntry),
      status: decision,
      decidedAt: nowISO,
      decidedBy: caller.uid,
      updatedAt: nowISO,
    };
    tx.set(ref, entry);
    return { entry };
  });
}
