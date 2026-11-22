import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import { doc, getDocFromServer, getFirestore } from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import { OFFICIAL_APP_URL } from '../config/appMeta';
import { sanitizeSharedApplicationOrigin } from '../domain/businessLogic';

declare const __YILLE_APP_URL__: string | undefined;

const app = initializeApp(firebaseConfig);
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

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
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
