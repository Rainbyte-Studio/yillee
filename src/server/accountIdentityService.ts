import type { Firestore } from 'firebase-admin/firestore';
import type { UserProfile } from '../types/domain.ts';
import {
  InvitationRedemptionError,
  isValidFirestoreId,
  type VerifiedCallerIdentity,
} from './invitationRedemptionService.ts';

export interface SyncUserProfileIdentityParams {
  db: Firestore;
  caller: VerifiedCallerIdentity | null | undefined;
  displayName?: string;
  serverNowISO?: string;
}

export interface SyncUserProfileIdentityResult {
  uid: string;
  email: string;
  previousEmail: string;
  emailChanged: boolean;
  displayName: string;
  updatedMembershipsCount: number;
  profile: UserProfile;
}

/**
 * Synchronizes a user's Firestore `/users/{uid}` profile and informational email fields
 * on their own UID-bound workspace memberships after a verified Firebase Authentication
 * email update (`verifyBeforeUpdateEmail` + `applyActionCode`).
 *
 * Security invariants:
 * - Strictly requires an authenticated caller with a verified Firebase Auth ID token (`emailVerified == true`).
 * - Always derives the canonical email from the verified Firebase Auth token (`caller.email`), never from untrusted request body fields.
 * - Preserves `uid`, `notificationPreferences`, `activeWorkspaceId`, `themePreference`, `reducedTransparency`, `dismissedSetupChecklists`, and `createdAt`.
 * - Preserves all Studio and Client Portal roles, workspace IDs, and client bindings on membership records.
 * - Never modifies any other user's profile or transfers memberships across UIDs.
 */
export async function syncUserProfileIdentityOnServer(
  params: SyncUserProfileIdentityParams
): Promise<SyncUserProfileIdentityResult> {
  const {
    db,
    caller,
    displayName,
    serverNowISO = new Date().toISOString(),
  } = params;

  if (!caller || !isValidFirestoreId(caller.uid) || !caller.email?.trim()) {
    throw new InvitationRedemptionError(
      401,
      'UNAUTHENTICATED',
      'You must sign in before synchronizing your account identity.'
    );
  }

  if (!caller.emailVerified) {
    throw new InvitationRedemptionError(
      403,
      'EMAIL_NOT_VERIFIED',
      'Your Firebase Authentication email address must be verified before synchronizing your profile email.'
    );
  }

  const uid = caller.uid.trim();
  const verifiedEmail = caller.email.trim().toLowerCase();
  const requestedDisplayName =
    typeof displayName === 'string' ? displayName.trim().slice(0, 120) : undefined;

  const userRef = db.collection('users').doc(uid);
  // Membership index documents store the member's UID in `userId` (WorkspaceMember).
  const membershipsSnap = await db
    .collection('user_memberships')
    .where('userId', '==', uid)
    .get();

  return db.runTransaction(async (tx) => {
    const userSnap = await tx.get(userRef);

    const workspaceMemberRefs = membershipsSnap.docs.map((docSnap) => {
      const data = docSnap.data();
      const wsId = String(data.workspaceId || '');
      return wsId && isValidFirestoreId(wsId)
        ? db.collection('workspaces').doc(wsId).collection('members').doc(uid)
        : null;
    });

    const workspaceMemberSnaps = await Promise.all(
      workspaceMemberRefs.map((ref) => (ref ? tx.get(ref) : Promise.resolve(null)))
    );

    const existingData = userSnap.exists ? (userSnap.data() as Partial<UserProfile>) : null;
    const previousEmail = (existingData?.email || verifiedEmail).trim().toLowerCase();
    const resolvedDisplayName =
      requestedDisplayName !== undefined
        ? requestedDisplayName
        : existingData?.displayName || verifiedEmail.split('@')[0] || 'User';

    const emailChanged = previousEmail !== verifiedEmail;
    const displayNameChanged =
      requestedDisplayName !== undefined && requestedDisplayName !== (existingData?.displayName || '');

    const updatedProfile: UserProfile = {
      uid,
      email: verifiedEmail,
      displayName: resolvedDisplayName,
      themePreference: existingData?.themePreference || 'light',
      reducedTransparency: existingData?.reducedTransparency ?? false,
      activeWorkspaceId: existingData?.activeWorkspaceId || '',
      dismissedSetupChecklists: existingData?.dismissedSetupChecklists,
      notificationPreferences: existingData?.notificationPreferences,
      createdAt: existingData?.createdAt || serverNowISO,
      updatedAt:
        !userSnap.exists || emailChanged || displayNameChanged
          ? serverNowISO
          : existingData?.updatedAt || serverNowISO,
    };

    if (!userSnap.exists) {
      const cleanCreate: Record<string, unknown> = {
        uid: updatedProfile.uid,
        email: updatedProfile.email,
        displayName: updatedProfile.displayName,
        themePreference: updatedProfile.themePreference,
        reducedTransparency: updatedProfile.reducedTransparency,
        createdAt: updatedProfile.createdAt,
        updatedAt: updatedProfile.updatedAt,
      };
      if (updatedProfile.activeWorkspaceId !== undefined) {
        cleanCreate.activeWorkspaceId = updatedProfile.activeWorkspaceId;
      }
      if (updatedProfile.dismissedSetupChecklists !== undefined) {
        cleanCreate.dismissedSetupChecklists = updatedProfile.dismissedSetupChecklists;
      }
      if (updatedProfile.notificationPreferences !== undefined) {
        cleanCreate.notificationPreferences = updatedProfile.notificationPreferences;
      }
      tx.set(userRef, cleanCreate);
    } else if (emailChanged || displayNameChanged) {
      tx.update(userRef, {
        email: verifiedEmail,
        displayName: resolvedDisplayName,
        updatedAt: serverNowISO,
      });
    }

    let updatedMembershipsCount = 0;

    membershipsSnap.docs.forEach((membershipDoc, idx) => {
      const mData = membershipDoc.data();
      if ((mData.userId ?? mData.uid) !== uid) return;

      const memberEmailChanged = (mData.email || '').trim().toLowerCase() !== verifiedEmail;
      const memberNameChanged =
        requestedDisplayName !== undefined && mData.displayName !== resolvedDisplayName;

      if (memberEmailChanged || memberNameChanged) {
        const patch: Record<string, unknown> = {
          email: verifiedEmail,
          updatedAt: serverNowISO,
        };
        if (requestedDisplayName !== undefined) {
          patch.displayName = resolvedDisplayName;
        }
        tx.update(membershipDoc.ref, patch);
        updatedMembershipsCount += 1;
      }

      const wsMemberSnap = workspaceMemberSnaps[idx];
      if (wsMemberSnap && wsMemberSnap.exists) {
        const wsMemberData = wsMemberSnap.data() || {};
        if ((wsMemberData.userId ?? wsMemberData.uid) === uid) {
          const wsEmailChanged =
            (wsMemberData.email || '').trim().toLowerCase() !== verifiedEmail;
          const wsNameChanged =
            requestedDisplayName !== undefined &&
            wsMemberData.displayName !== resolvedDisplayName;
          if (wsEmailChanged || wsNameChanged) {
            const wsPatch: Record<string, unknown> = {
              email: verifiedEmail,
              updatedAt: serverNowISO,
            };
            if (requestedDisplayName !== undefined) {
              wsPatch.displayName = resolvedDisplayName;
            }
            tx.update(wsMemberSnap.ref, wsPatch);
          }
        }
      }
    });

    return {
      uid,
      email: verifiedEmail,
      previousEmail,
      emailChanged,
      displayName: resolvedDisplayName,
      updatedMembershipsCount,
      profile: updatedProfile,
    };
  });
}
