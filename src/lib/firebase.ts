import { initializeApp } from 'firebase/app';
import { initializeAppCheck, ReCaptchaEnterpriseProvider } from 'firebase/app-check';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import { doc, getDocFromServer, getFirestore } from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import { OFFICIAL_APP_URL } from '../config/appMeta';
import { APP_CHECK_RECAPTCHA_ENTERPRISE_SITE_KEY, shouldInitializeAppCheck } from '../config/appCheck';
import { sanitizeSharedApplicationOrigin } from '../domain/businessLogic';
import {
  FirestoreOperationError,
  normalizeFirestoreCode,
  toUserSafeFirestoreMessage,
} from '../domain/firestoreErrors';

export { FirestoreOperationError, toUserSafeFirestoreMessage };

declare const __YILLE_APP_URL__: string | undefined;

const app = initializeApp(firebaseConfig);

// App Check must start before Firestore/Auth requests so they carry App Check tokens.
// Browser only, and only on hostnames registered on the reCAPTCHA Enterprise key.
if (typeof window !== 'undefined' && typeof document !== 'undefined' && shouldInitializeAppCheck(window.location?.hostname)) {
  try {
    initializeAppCheck(app, {
      provider: new ReCaptchaEnterpriseProvider(APP_CHECK_RECAPTCHA_ENTERPRISE_SITE_KEY),
      isTokenAutoRefreshEnabled: true,
    });
  } catch (err) {
    // Never block the app on App Check; requests continue as unverified until enforcement.
    console.warn('App Check initialization failed:', err instanceof Error ? err.message : String(err));
  }
}
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();

/**
 * Resolves the published application origin for generating Client Portal and Studio invitation links.
 * - Uses OFFICIAL_APP_URL (https://app.yillee.com) when the application is running on app.yillee.com
 *   or when officialDomainOperational is true.
 * - While app.yillee.com HTTPS/TLS certificate provisioning is pending, preserves the active
 *   published origin so generated invitation links remain immediately usable.
 * - Never returns an AI Studio preview URL (`ais-dev-*` or `ais-pre-*`).
 * - Never derives links from unvalidated Host or forwarded headers.
 */
export function resolveCanonicalPortalOrigin(options?: {
  appUrl?: string;
  windowOrigin?: string;
  officialDomainOperational?: boolean;
}): string {
  if (options?.officialDomainOperational) {
    return OFFICIAL_APP_URL;
  }

  const browserOrigin = sanitizeSharedApplicationOrigin(
    options?.windowOrigin ?? (typeof window !== 'undefined' ? window.location.origin : '')
  );

  if (browserOrigin === OFFICIAL_APP_URL) {
    return OFFICIAL_APP_URL;
  }

  if (browserOrigin) {
    return browserOrigin;
  }

  const rawAppUrl =
    options?.appUrl ?? (typeof __YILLE_APP_URL__ !== 'undefined' ? __YILLE_APP_URL__ : '');
  if (rawAppUrl && rawAppUrl.trim() !== 'MY_APP_URL') {
    const cleanRuntime = sanitizeSharedApplicationOrigin(rawAppUrl);
    if (cleanRuntime) {
      return cleanRuntime;
    }
  }

  return '';
}

export function getCanonicalPortalOrigin(): string {
  return resolveCanonicalPortalOrigin();
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  if (error instanceof FirestoreOperationError) throw error;

  const code = normalizeFirestoreCode(error);
  // Redacted diagnostics: no uid, email or provider identifiers.
  console.error(
    'Firestore Error:',
    JSON.stringify({
      code: code || 'unknown',
      error: error instanceof Error ? error.message : String(error),
      operationType,
      path,
      signedIn: Boolean(auth.currentUser),
    })
  );
  throw new FirestoreOperationError(toUserSafeFirestoreMessage(error), code, operationType, path);
}

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

testConnection();
