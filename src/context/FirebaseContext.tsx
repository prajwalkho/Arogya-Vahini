import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut as firebaseSignOut, User } from 'firebase/auth';
import { auth, googleAuthProvider } from '../lib/firebase';
import { subscribeUserCloudCounts, syncUserProfileToFirestore } from '../lib/firestoreVault';

interface FirebaseContextValue {
  user: User | null;
  isAuthReady: boolean;
  signingIn: boolean;
  authError: string | null;
  cloudCounts: { patients: number; referrals: number } | null;
  signInWithGoogle: () => Promise<User | null>;
  signOut: () => Promise<void>;
}

const FirebaseContext = createContext<FirebaseContextValue>({
  user: null,
  isAuthReady: false,
  signingIn: false,
  authError: null,
  cloudCounts: null,
  signInWithGoogle: async () => null,
  signOut: async () => {},
});

export const FirebaseProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [isAuthReady, setIsAuthReady] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [cloudCounts, setCloudCounts] = useState<{ patients: number; referrals: number } | null>(null);

  useEffect(() => {
    let unsubCounts: (() => void) | null = null;

    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setIsAuthReady(true);

      if (unsubCounts) {
        unsubCounts();
        unsubCounts = null;
      }

      if (nextUser && nextUser.emailVerified) {
        try {
          await syncUserProfileToFirestore(nextUser);
          unsubCounts = subscribeUserCloudCounts(nextUser.uid, setCloudCounts);
        } catch (err) {
          console.error('Firebase sync initialization warning:', err);
        }
      } else {
        setCloudCounts(null);
      }
    });

    return () => {
      unsubscribe();
      if (unsubCounts) unsubCounts();
    };
  }, []);

  const signInWithGoogle = useCallback(async () => {
    setSigningIn(true);
    setAuthError(null);
    try {
      const result = await signInWithPopup(auth, googleAuthProvider);
      if (result.user.emailVerified) {
        await syncUserProfileToFirestore(result.user);
      }
      return result.user;
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Google sign-in failed.';
      setAuthError(message);
      return null;
    } finally {
      setSigningIn(false);
    }
  }, []);

  const signOut = useCallback(async () => {
    setAuthError(null);
    await firebaseSignOut(auth);
    setCloudCounts(null);
  }, []);

  return (
    <FirebaseContext.Provider
      value={{
        user,
        isAuthReady,
        signingIn,
        authError,
        cloudCounts,
        signInWithGoogle,
        signOut,
      }}
    >
      {children}
    </FirebaseContext.Provider>
  );
};

export function useFirebase() {
  return useContext(FirebaseContext);
}
