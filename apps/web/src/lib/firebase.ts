import { initializeApp, getApps, getApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut } from 'firebase/auth';
import {
  doc,
  getDoc,
  getDocFromServer,
  getFirestore,
  serverTimestamp,
  setDoc,
} from 'firebase/firestore';
import firebaseConfig from '../../../../firebase-applet-config.json';

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);

export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();

export const signInWithGoogle = () => signInWithPopup(auth, googleProvider);
export const signOutAccount = () => signOut(auth);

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
  path: string | null,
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
  console.error('Firestore Error:', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function verifyFirestoreConnection(): Promise<{ ok: boolean; error?: string }> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return { ok: true };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (message.includes('the client is offline')) {
      return { ok: false, error: 'Database client offline' };
    }
    // Permission error or missing test doc still proves live server round-trip
    return { ok: true };
  }
}

export async function ensureStudentProfile(): Promise<{ displayName: string } | null> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return null;

  const path = `player_profiles/${user.uid}`;
  const ref = doc(db, 'player_profiles', user.uid);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      const cleanName =
        (user.displayName ?? 'Kota Aspirant')
          .trim()
          .replace(/[^a-zA-Z0-9 _.-]/g, '')
          .slice(0, 24) || 'Kota Aspirant';

      await setDoc(ref, {
        uid: user.uid,
        displayName: cleanName.length >= 2 ? cleanName : 'Kota Aspirant',
        matchesPlayed: 0,
        bestRank: 0,
        bestNotes: 0,
        unlockedTitle: 'Fresher Aspirant',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return { displayName: cleanName };
    }
    const data = snap.data();
    return { displayName: String(data.displayName || 'Kota Aspirant') };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}
