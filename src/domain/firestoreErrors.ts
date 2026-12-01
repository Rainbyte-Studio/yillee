/**
 * User-safe mapping for Firestore client errors. Messages never include
 * identity data (uid, email, provider info).
 */
const FIRESTORE_USER_MESSAGES: Record<string, string> = {
  'permission-denied': 'You do not have permission to perform this action.',
  unauthenticated: 'Your session has expired. Please sign in again.',
  'not-found': 'This record is no longer available.',
  'already-exists': 'This record already exists.',
  'failed-precondition': 'This action cannot be completed right now. Please refresh and try again.',
  aborted: 'Another change was saved at the same time. Please try again.',
  unavailable: 'Connection problem. Please check your network and try again.',
  'deadline-exceeded': 'The request took too long. Please try again.',
  'resource-exhausted': 'Too many requests. Please wait a moment and try again.',
};

/**
 * Error surfaced to UI after a failed Firestore operation. The message is
 * user-safe and never contains identity data (uid, email, provider info).
 */
export class FirestoreOperationError extends Error {
  readonly code: string;
  readonly operationType: string;
  readonly path: string | null;

  constructor(message: string, code: string, operationType: string, path: string | null) {
    super(message);
    this.name = 'FirestoreOperationError';
    this.code = code;
    this.operationType = operationType;
    this.path = path;
  }
}

export function normalizeFirestoreCode(error: unknown): string {
  const raw = String((error as { code?: unknown })?.code ?? '').toLowerCase();
  return raw.startsWith('firestore/') ? raw.slice('firestore/'.length) : raw;
}

const OTHER_FIRESTORE_CODES = new Set([
  'cancelled',
  'unknown',
  'invalid-argument',
  'out-of-range',
  'unimplemented',
  'internal',
  'data-loss',
]);

export function toUserSafeFirestoreMessage(error: unknown): string {
  const code = normalizeFirestoreCode(error);
  if (code && FIRESTORE_USER_MESSAGES[code]) return FIRESTORE_USER_MESSAGES[code];
  const isFirestoreCode = code !== '' && OTHER_FIRESTORE_CODES.has(code);
  if (!isFirestoreCode && error instanceof Error && error.message) {
    // Domain/validation errors thrown inside repository calls are already user-facing.
    return error.message;
  }
  return 'Something went wrong. Please try again.';
}
