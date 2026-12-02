import { createContext, useContext, useEffect, useRef, useState } from 'react';
import {
  browserSessionPersistence,
  EmailAuthProvider,
  linkWithCredential,
  onAuthStateChanged,
  reauthenticateWithCredential,
  sendEmailVerification,
  setPersistence,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updatePassword,
} from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { auth, db, googleProvider } from '../lib/firebase';
import {
  ensureAdminRecord,
  getAdminTotpConfig,
  saveAdminTotpConfig,
  updateAdminRecoveryHashes,
} from '../lib/firestoreService';
import {
  generateRecoveryCodes,
  hashRecoveryCodes,
  verifyAndConsumeRecoveryCode,
  verifyTotpCode,
} from '../lib/totp';

const BOOTSTRAP_ADMIN_EMAIL = 'ayaanzakir12345@gmail.com';
const DEFAULT_ADMIN_USERNAME = 'admin';
const MAX_2FA_ATTEMPTS = 5;
const COOLDOWN_SECONDS = 30;

function resolveAdminLoginEmail(identifier) {
  const trimmed = (identifier || '').trim();
  if (!trimmed) {
    throw new Error('Enter your admin username or email address.');
  }
  if (trimmed.includes('@')) {
    return trimmed;
  }
  if (trimmed.toLowerCase() === DEFAULT_ADMIN_USERNAME) {
    return BOOTSTRAP_ADMIN_EMAIL;
  }
  throw new Error(
    `Unknown admin username "${trimmed}". Use "${DEFAULT_ADMIN_USERNAME}" or your full administrator email address.`
  );
}

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [adminRoleVerified, setAdminRoleVerified] = useState(false);
  const [needsEmailVerification, setNeedsEmailVerification] = useState(false);
  const [unauthorizedUser, setUnauthorizedUser] = useState(false);
  const [authError, setAuthError] = useState(null);

  // Two-Factor Authentication state (strictly in-memory so every startup requires 2FA)
  const [twoFactorStatus, setTwoFactorStatus] = useState('idle'); // 'idle' | 'loading' | 'needs_setup' | 'needs_verify' | 'verified'
  const [totpConfig, setTotpConfig] = useState(null);
  const [twoFactorError, setTwoFactorError] = useState(null);
  const [failedAttempts, setFailedAttempts] = useState(0);
  const [cooldownUntil, setCooldownUntil] = useState(0);
  const [cooldownRemaining, setCooldownRemaining] = useState(0);

  const startupCheckedRef = useRef(false);

  useEffect(() => {
    if (!cooldownUntil) {
      setCooldownRemaining(0);
      return undefined;
    }
    const updateCountdown = () => {
      const diff = Math.ceil((cooldownUntil - Date.now()) / 1000);
      if (diff <= 0) {
        setCooldownUntil(0);
        setCooldownRemaining(0);
        setFailedAttempts(0);
      } else {
        setCooldownRemaining(diff);
      }
    };
    updateCountdown();
    const timer = setInterval(updateCountdown, 500);
    return () => clearInterval(timer);
  }, [cooldownUntil]);

  useEffect(() => {
    let active = true;
    let unsub = () => {};

    const initAuth = async () => {
      try {
        await setPersistence(auth, browserSessionPersistence);
      } catch {
        // Fallback if browser restricts persistence mode
      }

      if (!active) return;

      unsub = onAuthStateChanged(auth, async (firebaseUser) => {
        if (!active) return;

        // Require explicit Admin + 2FA authentication on cold startup / fresh launch
        if (!startupCheckedRef.current) {
          startupCheckedRef.current = true;
          if (firebaseUser) {
            setTwoFactorStatus('idle');
            setTotpConfig(null);
            setAdminRoleVerified(false);
          }
        }

        setUser(firebaseUser);
        setAdminRoleVerified(false);
        setNeedsEmailVerification(false);
        setUnauthorizedUser(false);
        setTotpConfig(null);
        setTwoFactorError(null);

        if (!firebaseUser) {
          setTwoFactorStatus('idle');
          setLoading(false);
          return;
        }

        if (!firebaseUser.emailVerified) {
          setNeedsEmailVerification(true);
          setTwoFactorStatus('idle');
          setLoading(false);
          return;
        }

        try {
          setTwoFactorStatus('loading');
          const emailLower = (firebaseUser.email || '').toLowerCase();
          let isAuthorized = false;

          if (emailLower === BOOTSTRAP_ADMIN_EMAIL) {
            await ensureAdminRecord({
              uid: firebaseUser.uid,
              email: firebaseUser.email || BOOTSTRAP_ADMIN_EMAIL,
              displayName: firebaseUser.displayName || 'AYN Studios Admin',
            });
            isAuthorized = true;
          } else {
            const adminSnap = await getDoc(doc(db, 'admins', firebaseUser.uid));
            if (adminSnap.exists() && adminSnap.data()?.role === 'admin') {
              isAuthorized = true;
            }
          }

          if (!active) return;

          if (!isAuthorized) {
            setUnauthorizedUser(true);
            setTwoFactorStatus('idle');
            setLoading(false);
            return;
          }

          setAdminRoleVerified(true);

          const existingTotp = await getAdminTotpConfig(firebaseUser.uid);
          if (!active) return;

          if (existingTotp && existingTotp.enabled && existingTotp.secret) {
            setTotpConfig(existingTotp);
            setTwoFactorStatus('needs_verify');
          } else {
            setTotpConfig(null);
            setTwoFactorStatus('needs_setup');
          }
        } catch (err) {
          if (!active) return;
          setTwoFactorStatus('idle');
          setAuthError(
            err instanceof Error ? err.message : 'Unable to verify administrator privileges.'
          );
        } finally {
          if (active) setLoading(false);
        }
      });
    };

    void initAuth();

    return () => {
      active = false;
      unsub();
    };
  }, []);

  const isAdminReady = Boolean(
    user &&
      user.emailVerified &&
      adminRoleVerified &&
      twoFactorStatus === 'verified'
  );

  const registerFailedAttempt = () => {
    const next = failedAttempts + 1;
    setFailedAttempts(next);
    if (next >= MAX_2FA_ATTEMPTS) {
      setCooldownUntil(Date.now() + COOLDOWN_SECONDS * 1000);
    }
  };

  const hasPasswordProvider = Boolean(
    user?.providerData?.some((p) => p.providerId === 'password')
  );

  const loginWithEmail = async (identifier, password) => {
    setAuthError(null);
    try {
      const resolvedEmail = resolveAdminLoginEmail(identifier);
      await setPersistence(auth, browserSessionPersistence);
      await signInWithEmailAndPassword(auth, resolvedEmail, password);
    } catch (err) {
      const code = err?.code || '';
      if (code === 'auth/operation-not-allowed') {
        setAuthError(
          'Email/Password sign-in is not yet enabled in Firebase Console. Open Authentication → Sign-in method for project charismatic-access-vg33w, enable Email/Password, or sign in with Google Admin.'
        );
      } else if (
        code === 'auth/invalid-credential' ||
        code === 'auth/wrong-password' ||
        code === 'auth/user-not-found'
      ) {
        setAuthError(
          'Invalid username/email or password. If you have not created a password yet, sign in with Google Admin and set one in Settings.'
        );
      } else if (code === 'auth/too-many-requests') {
        setAuthError('Too many failed attempts. Please wait a moment and try again.');
      } else {
        setAuthError(err instanceof Error ? err.message : 'Sign-in failed.');
      }
      throw err;
    }
  };

  const loginWithGoogle = async () => {
    setAuthError(null);
    try {
      await setPersistence(auth, browserSessionPersistence);
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const code = err?.code || '';
      if (code === 'auth/popup-closed-by-user') {
        setAuthError('Sign-in popup was closed before completing.');
      } else {
        setAuthError(err instanceof Error ? err.message : 'Google sign-in failed.');
      }
      throw err;
    }
  };

  const completeTwoFactorEnrollment = async ({ secret, code, recoveryCodes }) => {
    if (!user || !adminRoleVerified) {
      throw new Error('Administrator authentication is required.');
    }
    if (cooldownRemaining > 0) {
      throw new Error(`Too many attempts. Wait ${cooldownRemaining}s before trying again.`);
    }
    setTwoFactorError(null);

    const ok = await verifyTotpCode(secret, code);
    if (!ok) {
      registerFailedAttempt();
      const msg = 'Invalid 6-digit authenticator code. Check device time and try again.';
      setTwoFactorError(msg);
      throw new Error(msg);
    }

    const recoveryCodeHashes = await hashRecoveryCodes(recoveryCodes);
    await saveAdminTotpConfig({
      uid: user.uid,
      secret,
      recoveryCodeHashes,
    });

    setTotpConfig({
      uid: user.uid,
      secret,
      enabled: true,
      recoveryCodeHashes,
      enrolledAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });
    setFailedAttempts(0);
    setCooldownUntil(0);
    setTwoFactorStatus('verified');
  };

  const verifyTwoFactorLogin = async (codeInput, useRecoveryCode = false) => {
    if (!user || !totpConfig) {
      throw new Error('No 2FA configuration loaded for this administrator.');
    }
    if (cooldownRemaining > 0) {
      const msg = `Too many failed attempts. Please wait ${cooldownRemaining}s.`;
      setTwoFactorError(msg);
      throw new Error(msg);
    }
    setTwoFactorError(null);

    if (useRecoveryCode) {
      const result = await verifyAndConsumeRecoveryCode(
        codeInput,
        totpConfig.recoveryCodeHashes || []
      );
      if (!result.valid) {
        registerFailedAttempt();
        const msg = 'Invalid or already used backup recovery code.';
        setTwoFactorError(msg);
        throw new Error(msg);
      }
      await updateAdminRecoveryHashes(user.uid, result.remainingHashes);
      setTotpConfig((prev) =>
        prev
          ? {
              ...prev,
              recoveryCodeHashes: result.remainingHashes,
              updatedAt: new Date().toISOString(),
            }
          : prev
      );
      setFailedAttempts(0);
      setCooldownUntil(0);
      setTwoFactorStatus('verified');
      return;
    }

    const valid = await verifyTotpCode(totpConfig.secret, codeInput);
    if (!valid) {
      registerFailedAttempt();
      const msg = 'Invalid 6-digit verification code. Try again.';
      setTwoFactorError(msg);
      throw new Error(msg);
    }

    setFailedAttempts(0);
    setCooldownUntil(0);
    setTwoFactorStatus('verified');
  };

  const regenerateBackupCodes = async (currentTotpCode) => {
    if (!user || !totpConfig) {
      throw new Error('2FA must be active to regenerate backup codes.');
    }
    const valid = await verifyTotpCode(totpConfig.secret, currentTotpCode);
    if (!valid) {
      throw new Error('Current 6-digit authenticator code is invalid.');
    }
    const freshCodes = generateRecoveryCodes(8);
    const freshHashes = await hashRecoveryCodes(freshCodes);
    await updateAdminRecoveryHashes(user.uid, freshHashes);
    setTotpConfig((prev) =>
      prev
        ? {
            ...prev,
            recoveryCodeHashes: freshHashes,
            updatedAt: new Date().toISOString(),
          }
        : prev
    );
    return freshCodes;
  };

  const resetAuthenticatorSecret = async ({
    currentCode,
    newSecret,
    newCode,
    newRecoveryCodes,
  }) => {
    if (!user || !totpConfig) {
      throw new Error('2FA configuration not found.');
    }
    const currentValid = await verifyTotpCode(totpConfig.secret, currentCode);
    if (!currentValid) {
      throw new Error('Current 6-digit authenticator code is invalid.');
    }
    const nextValid = await verifyTotpCode(newSecret, newCode);
    if (!nextValid) {
      throw new Error('New 6-digit authenticator code does not match the new QR secret.');
    }
    const hashes = await hashRecoveryCodes(newRecoveryCodes);
    await saveAdminTotpConfig({
      uid: user.uid,
      secret: newSecret,
      recoveryCodeHashes: hashes,
    });
    setTotpConfig((prev) =>
      prev
        ? {
            ...prev,
            secret: newSecret,
            recoveryCodeHashes: hashes,
            updatedAt: new Date().toISOString(),
          }
        : prev
    );
  };

  const logout = async () => {
    setAuthError(null);
    setTwoFactorError(null);
    setAdminRoleVerified(false);
    setTwoFactorStatus('idle');
    setTotpConfig(null);
    setFailedAttempts(0);
    setCooldownUntil(0);
    await signOut(auth);
  };

  const resendVerification = async () => {
    if (!auth.currentUser) return;
    await sendEmailVerification(auth.currentUser);
  };

  const linkAdminPassword = async (newPassword) => {
    if (!auth.currentUser || !auth.currentUser.email) {
      throw new Error('No authenticated admin session.');
    }
    const alreadyLinked = auth.currentUser.providerData.some(
      (p) => p.providerId === 'password'
    );
    if (alreadyLinked) {
      throw new Error('Password login is already enabled for this admin account.');
    }
    try {
      const cred = EmailAuthProvider.credential(auth.currentUser.email, newPassword);
      const result = await linkWithCredential(auth.currentUser, cred);
      setUser(result.user);
    } catch (err) {
      const code = err?.code || '';
      if (code === 'auth/operation-not-allowed') {
        throw new Error(
          'Enable Email/Password under Firebase Console → Authentication → Sign-in method first.'
        );
      }
      if (code === 'auth/requires-recent-login') {
        throw new Error(
          'Please sign out and sign back in with Google Admin, then set your password again.'
        );
      }
      throw err;
    }
  };

  const changeAdminPassword = async (currentPassword, newPassword) => {
    if (!auth.currentUser || !auth.currentUser.email) {
      throw new Error('No authenticated admin session.');
    }
    const passwordLinked = auth.currentUser.providerData.some(
      (p) => p.providerId === 'password'
    );
    if (!passwordLinked) {
      throw new Error(
        'No password is set on this admin account yet. Use Set Admin Password first.'
      );
    }
    const cred = EmailAuthProvider.credential(auth.currentUser.email, currentPassword);
    await reauthenticateWithCredential(auth.currentUser, cred);
    await updatePassword(auth.currentUser, newPassword);
  };

  const clearAuthError = () => setAuthError(null);
  const clearTwoFactorError = () => setTwoFactorError(null);

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        isAdminReady,
        adminRoleVerified,
        needsEmailVerification,
        unauthorizedUser,
        authError,
        hasPasswordProvider,
        twoFactorStatus,
        twoFactorError,
        twoFactorCooldownSeconds: cooldownRemaining,
        recoveryCodesRemaining: totpConfig?.recoveryCodeHashes?.length ?? 0,
        loginWithEmail,
        loginWithGoogle,
        completeTwoFactorEnrollment,
        verifyTwoFactorLogin,
        regenerateBackupCodes,
        resetAuthenticatorSecret,
        logout,
        resendVerification,
        linkAdminPassword,
        changeAdminPassword,
        clearAuthError,
        clearTwoFactorError,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
