import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  updateProfile,
} from 'firebase/auth';
import {
  doc,
  getDoc,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from './firebase';
import { CitizenAccount } from '../types';

const USERNAME_RE = /^[a-z0-9._-]{3,40}$/;

export function normalizeCitizenUsername(raw: string): string {
  return String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._-]/g, '')
    .slice(0, 40);
}

export function translateFirebaseCitizenError(err: unknown): string {
  const code = String((err as { code?: string })?.code || '');
  const message = String((err as { message?: string })?.message || '');

  if (code === 'auth/operation-not-allowed') {
    return 'Email and password sign-in is not yet turned on in Firebase Console. Enable Email/Password under Authentication > Sign-in method.';
  }
  if (
    code === 'auth/invalid-credential' ||
    code === 'auth/wrong-password' ||
    code === 'auth/user-not-found'
  ) {
    return 'Incorrect email, username, or password.';
  }
  if (code === 'auth/email-already-in-use') {
    return 'An account with this email already exists. Please sign in instead.';
  }
  if (code === 'auth/weak-password') {
    return 'Choose a stronger password (at least 8 characters).';
  }
  if (code === 'auth/invalid-email') {
    return 'Enter a valid email address.';
  }
  if (code === 'auth/too-many-requests') {
    return 'Too many attempts. Please wait a few minutes and try again.';
  }
  if (code === 'auth/network-request-failed') {
    return 'Network error while reaching authentication. Check your internet connection.';
  }
  if (code === 'permission-denied') {
    return 'Could not access your citizen profile. Please sign in again.';
  }
  if (message && !message.includes('Firebase:') && message.length < 180) {
    return message;
  }
  return 'Could not complete citizen sign-in right now. Please try again.';
}

function maskWalletShort(val: string): string {
  const clean = String(val || '').replace(/\s+/g, '');
  if (!clean) return '';
  if (clean.length <= 4) return '****';
  return `${'*'.repeat(Math.max(4, clean.length - 4))}${clean.slice(-4)}`;
}

function mapDocToCitizenAccount(data: Record<string, any>): CitizenAccount {
  return {
    email: String(data.email || ''),
    name: String(data.name || 'Citizen'),
    username: String(data.username || ''),
    wallet: String(data.walletMasked || ''),
    plan: data.plan === 'yearly' ? 'yearly' : 'monthly',
    amount: Number(data.amount) || (data.plan === 'yearly' ? 500 : 50),
    verified: Boolean(data.verified),
    premium: Boolean(data.premium),
    createdAt: String(data.createdAt || new Date().toISOString()),
    paymentProvider: data.paymentProvider ? String(data.paymentProvider) : undefined,
    paymentChannel: data.paymentChannel ? String(data.paymentChannel) : undefined,
    paymentMode: data.paymentMode === 'live' ? 'live' : data.paymentMode === 'sandbox' ? 'sandbox' : undefined,
    paymentVerifiedAt: data.paymentVerifiedAt ? String(data.paymentVerifiedAt) : undefined,
    watchlistConstituencies: Array.isArray(data.watchlistConstituencies)
      ? data.watchlistConstituencies.map((x: unknown) => String(x))
      : [],
    watchlistProjectIds: Array.isArray(data.watchlistProjectIds)
      ? data.watchlistProjectIds.map((x: unknown) => String(x))
      : [],
  };
}

export async function registerCitizenWithFirebase(input: {
  email: string;
  name: string;
  username: string;
  password: string;
  wallet?: string;
  plan: 'monthly' | 'yearly';
  premium: boolean;
  paymentMeta?: Record<string, string>;
  watchlistConstituencies?: string[];
  watchlistProjectIds?: string[];
}): Promise<{ account: CitizenAccount; idToken: string; uid: string }> {
  const cleanEmail = input.email.trim().toLowerCase();
  const cleanName = input.name.trim().slice(0, 80);
  const rawUser = normalizeCitizenUsername(input.username || cleanEmail.split('@')[0]);
  const cleanUsername = USERNAME_RE.test(rawUser)
    ? rawUser
    : normalizeCitizenUsername(`${rawUser}000`).slice(0, 12);

  if (!cleanName || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail) || input.password.length < 8) {
    throw new Error('Name, valid email, and a password of at least 8 characters are required.');
  }
  if (!USERNAME_RE.test(cleanUsername)) {
    throw new Error('Username must be 3–40 letters, numbers, dot, dash, or underscore.');
  }

  // Reserve check before creating auth account
  const usernameRef = doc(db, 'citizen_usernames', cleanUsername);
  try {
    const existingUsername = await getDoc(usernameRef);
    if (existingUsername.exists()) {
      throw new Error('That username is already taken. Please choose another username.');
    }
  } catch (err) {
    if (err instanceof Error && err.message.includes('already taken')) {
      throw err;
    }
    // Proceed — rule check will also reject duplicates atomically
  }

  const cred = await createUserWithEmailAndPassword(auth, cleanEmail, input.password);
  const uid = cred.user.uid;
  const nowIso = new Date().toISOString();

  await updateProfile(cred.user, { displayName: cleanName }).catch(() => {});

  const profilePayload: Record<string, any> = {
    uid,
    email: cleanEmail,
    name: cleanName,
    username: cleanUsername,
    walletMasked: maskWalletShort(input.wallet || ''),
    plan: input.plan === 'yearly' ? 'yearly' : 'monthly',
    amount: input.plan === 'yearly' ? 500 : 50,
    verified: true,
    premium: Boolean(input.premium),
    createdAt: nowIso,
    updatedAt: nowIso,
    watchlistConstituencies: Array.from(new Set((input.watchlistConstituencies || []).slice(0, 200))),
    watchlistProjectIds: Array.from(new Set((input.watchlistProjectIds || []).slice(0, 500))),
  };
  if (input.paymentMeta?.paymentProvider) {
    profilePayload.paymentProvider = String(input.paymentMeta.paymentProvider).slice(0, 64);
  }
  if (input.paymentMeta?.paymentChannel) {
    profilePayload.paymentChannel = String(input.paymentMeta.paymentChannel).slice(0, 64);
  }
  if (input.paymentMeta?.paymentMode === 'live' || input.paymentMeta?.paymentMode === 'sandbox') {
    profilePayload.paymentMode = input.paymentMeta.paymentMode;
  }
  if (input.paymentMeta?.paymentVerifiedAt) {
    profilePayload.paymentVerifiedAt = String(input.paymentMeta.paymentVerifiedAt).slice(0, 64);
  }

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'citizens', uid), profilePayload);
    batch.set(usernameRef, {
      uid,
      email: cleanEmail,
      username: cleanUsername,
      createdAt: nowIso,
    });
    await batch.commit();
  } catch (err) {
    // Avoid orphaned auth user if Firestore batch fails
    await cred.user.delete().catch(() => {});
    handleFirestoreError(err, OperationType.WRITE, `citizens/${uid}`);
  }

  const idToken = await cred.user.getIdToken();
  return {
    account: mapDocToCitizenAccount(profilePayload),
    idToken,
    uid,
  };
}

export async function signInCitizenWithFirebase(
  identifier: string,
  password: string
): Promise<{ account: CitizenAccount; idToken: string; uid: string }> {
  const cleanIdentifier = String(identifier || '').trim().toLowerCase();
  if (!cleanIdentifier || !password) {
    throw new Error('Enter your email or username and password.');
  }

  let targetEmail = cleanIdentifier;
  if (!cleanIdentifier.includes('@')) {
    const usernameKey = normalizeCitizenUsername(cleanIdentifier);
    if (!USERNAME_RE.test(usernameKey)) {
      throw new Error('Incorrect email, username, or password.');
    }
    const snap = await getDoc(doc(db, 'citizen_usernames', usernameKey));
    if (!snap.exists()) {
      throw new Error('Incorrect email, username, or password.');
    }
    const foundEmail = String(snap.data()?.email || '').trim().toLowerCase();
    if (!foundEmail) {
      throw new Error('Incorrect email, username, or password.');
    }
    targetEmail = foundEmail;
  }

  const cred = await signInWithEmailAndPassword(auth, targetEmail, password);
  const uid = cred.user.uid;
  const profileRef = doc(db, 'citizens', uid);
  const profileSnap = await getDoc(profileRef);

  let accountData: Record<string, any>;
  if (profileSnap.exists()) {
    accountData = profileSnap.data() as Record<string, any>;
  } else {
    // Self-heal missing profile doc for an authenticated Firebase user
    const fallbackUsername = normalizeCitizenUsername(
      (cred.user.email || targetEmail).split('@')[0]
    );
    const nowIso = new Date().toISOString();
    accountData = {
      uid,
      email: (cred.user.email || targetEmail).toLowerCase(),
      name: (cred.user.displayName || 'Citizen').slice(0, 80),
      username: USERNAME_RE.test(fallbackUsername) ? fallbackUsername : `citizen_${uid.slice(0, 6)}`,
      walletMasked: '',
      plan: 'monthly',
      amount: 50,
      verified: true,
      premium: false,
      createdAt: nowIso,
      updatedAt: nowIso,
      watchlistConstituencies: [],
      watchlistProjectIds: [],
    };
    await setDoc(profileRef, accountData);
  }

  const idToken = await cred.user.getIdToken();
  return {
    account: mapDocToCitizenAccount(accountData),
    idToken,
    uid,
  };
}

export async function loadCitizenProfileFromFirestore(
  uid: string
): Promise<CitizenAccount | null> {
  if (!uid) return null;
  try {
    const snap = await getDoc(doc(db, 'citizens', uid));
    if (!snap.exists()) return null;
    return mapDocToCitizenAccount(snap.data() as Record<string, any>);
  } catch (err) {
    console.warn('Could not load citizen profile:', err);
    return null;
  }
}

export async function saveCitizenWatchlistInFirestore(
  uid: string,
  constituencies: string[],
  projectIds: string[]
): Promise<void> {
  if (!uid || auth.currentUser?.uid !== uid) return;
  try {
    await updateDoc(doc(db, 'citizens', uid), {
      watchlistConstituencies: Array.from(new Set(constituencies.slice(0, 200))),
      watchlistProjectIds: Array.from(new Set(projectIds.slice(0, 500))),
      updatedAt: new Date().toISOString(),
    });
  } catch (err) {
    console.warn('Could not save citizen watchlist:', err);
  }
}

export async function saveCitizenPremiumInFirestore(
  uid: string,
  paymentMeta?: Record<string, string>
): Promise<CitizenAccount | null> {
  if (!uid || auth.currentUser?.uid !== uid) return null;
  const patch: Record<string, any> = {
    premium: true,
    updatedAt: new Date().toISOString(),
  };
  if (paymentMeta?.paymentProvider) {
    patch.paymentProvider = String(paymentMeta.paymentProvider).slice(0, 64);
  }
  if (paymentMeta?.paymentChannel) {
    patch.paymentChannel = String(paymentMeta.paymentChannel).slice(0, 64);
  }
  if (paymentMeta?.paymentMode === 'live' || paymentMeta?.paymentMode === 'sandbox') {
    patch.paymentMode = paymentMeta.paymentMode;
  }
  if (paymentMeta?.paymentVerifiedAt) {
    patch.paymentVerifiedAt = String(paymentMeta.paymentVerifiedAt).slice(0, 64);
  }
  try {
    await updateDoc(doc(db, 'citizens', uid), patch);
    return await loadCitizenProfileFromFirestore(uid);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `citizens/${uid}`);
    return null;
  }
}

export async function signOutCitizenFromFirebase(): Promise<void> {
  try {
    if (auth.currentUser) {
      await signOut(auth);
    }
  } catch {
    // Ignore sign-out errors
  }
}
