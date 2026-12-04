import { useEffect, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  Download,
  KeyRound,
  Lock,
  Moon,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Sun,
  User,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { BrandMark } from '../components/BrandMark';
import {
  buildOtpAuthUri,
  generateBase32Secret,
  generateQrDataUrl,
  generateRecoveryCodes,
} from '../lib/totp';

export function LoginPage() {
  const {
    user,
    needsEmailVerification,
    unauthorizedUser,
    authError,
    twoFactorStatus,
    twoFactorError,
    twoFactorCooldownSeconds,
    recoveryCodesRemaining,
    loginWithEmail,
    loginWithGoogle,
    completeTwoFactorEnrollment,
    verifyTwoFactorLogin,
    logout,
    resendVerification,
    clearAuthError,
    clearTwoFactorError,
  } = useAuth();
  const { isDark, toggleTheme } = useTheme();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [verificationSent, setVerificationSent] = useState(false);

  // 2FA Setup state
  const [setupSecret, setSetupSecret] = useState('');
  const [setupQrUrl, setSetupQrUrl] = useState('');
  const [setupCodes, setSetupCodes] = useState([]);
  const [savedBackupChecked, setSavedBackupChecked] = useState(false);
  const [copiedSecret, setCopiedSecret] = useState(false);
  const [copiedCodes, setCopiedCodes] = useState(false);

  // 2FA Verification input state
  const [totpCode, setTotpCode] = useState('');
  const [useRecoveryMode, setUseRecoveryMode] = useState(false);
  const [recoveryInput, setRecoveryInput] = useState('');

  useEffect(() => {
    if (twoFactorStatus !== 'needs_setup' || !user) return undefined;
    let active = true;
    const freshSecret = generateBase32Secret();
    const freshCodes = generateRecoveryCodes(8);
    setSetupSecret(freshSecret);
    setSetupCodes(freshCodes);
    setSavedBackupChecked(false);
    setTotpCode('');

    const uri = buildOtpAuthUri({
      secret: freshSecret,
      accountName: user.email || 'admin@aynstudios.com',
      issuer: 'AYN Studios',
    });
    generateQrDataUrl(uri)
      .then((url) => {
        if (active) setSetupQrUrl(url);
      })
      .catch(() => {
        if (active) setSetupQrUrl('');
      });

    return () => {
      active = false;
    };
  }, [twoFactorStatus, user?.uid]);

  useEffect(() => {
    if (twoFactorStatus === 'needs_verify') {
      setTotpCode('');
      setRecoveryInput('');
      setUseRecoveryMode(false);
    }
  }, [twoFactorStatus]);

  const handleEmailSubmit = async (e) => {
    e.preventDefault();
    if (!email.trim() || !password) return;
    setSubmitting(true);
    try {
      await loginWithEmail(email, password);
    } catch {
      // handled in AuthContext
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setSubmitting(true);
    try {
      await loginWithGoogle();
    } catch {
      // handled in AuthContext
    } finally {
      setSubmitting(false);
    }
  };

  const handleResend = async () => {
    await resendVerification();
    setVerificationSent(true);
  };

  const handleCopySecret = async () => {
    if (!setupSecret) return;
    try {
      await navigator.clipboard.writeText(setupSecret);
      setCopiedSecret(true);
      setTimeout(() => setCopiedSecret(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleCopyCodes = async () => {
    if (setupCodes.length === 0) return;
    try {
      await navigator.clipboard.writeText(setupCodes.join('\n'));
      setCopiedCodes(true);
      setTimeout(() => setCopiedCodes(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleDownloadCodes = () => {
    const content = [
      'AYN Studios — Admin 2FA Backup Recovery Codes',
      `Account: ${user?.email || 'Admin'}`,
      `Generated: ${new Date().toISOString()}`,
      '',
      'Each recovery code can be used once if you lose access to your authenticator app:',
      ...setupCodes.map((c, idx) => `${idx + 1}. ${c}`),
    ].join('\n');

    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'ayn-studios-2fa-recovery-codes.txt';
    a.click();
    URL.revokeObjectURL(url);
    setSavedBackupChecked(true);
  };

  const handleSetupSubmit = async (e) => {
    e.preventDefault();
    if (!savedBackupChecked) return;
    setSubmitting(true);
    try {
      await completeTwoFactorEnrollment({
        secret: setupSecret,
        code: totpCode,
        recoveryCodes: setupCodes,
      });
    } catch {
      // handled in AuthContext
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifySubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await verifyTwoFactorLogin(
        useRecoveryMode ? recoveryInput : totpCode,
        useRecoveryMode
      );
    } catch {
      // handled in AuthContext
    } finally {
      setSubmitting(false);
    }
  };

  const isWideCard = twoFactorStatus === 'needs_setup' && Boolean(user) && !needsEmailVerification && !unauthorizedUser;

  return (
    <div className="min-h-screen bg-[#f3f4f0] dark:bg-[#0f110d] text-[#222222] dark:text-[#f3f4f0] flex flex-col justify-center items-center p-4 sm:p-6 relative transition-colors">
      <button
        type="button"
        onClick={toggleTheme}
        aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
        className="absolute top-4 right-4 inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#222222] dark:text-[#f3f4f0] bg-white dark:bg-[#181a15] border border-[#e4e5df] dark:border-[#2c3027] hover:bg-neutral-100 dark:hover:bg-[#22251e] rounded-lg transition-colors cursor-pointer"
      >
        {isDark ? (
          <>
            <Sun className="w-3.5 h-3.5 text-[#b7f000]" />
            <span>Light</span>
          </>
        ) : (
          <>
            <Moon className="w-3.5 h-3.5" />
            <span>Dark</span>
          </>
        )}
      </button>

      <div
        className={`w-full ${
          isWideCard ? 'max-w-xl' : 'max-w-md'
        } bg-white dark:bg-[#181a15] border border-[#e4e5df] dark:border-[#2c3027] rounded-2xl p-6 sm:p-8 shadow-lg shadow-black/[0.03] dark:shadow-black/30 transition-all animate-fade-up relative overflow-hidden`}
      >
        <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-[#b7f000] via-[#b7f000] to-[#222222] dark:to-[#b7f000]/40" />
        <div className="flex items-center justify-between gap-3 mb-6 pt-1">
          <div className="flex items-center gap-3">
            <BrandMark size={44} />
            <div>
              <h1 className="font-display font-bold text-xl text-[#222222] dark:text-[#f3f4f0] tracking-tight">
                AYN Studios
              </h1>
              <p className="text-xs text-neutral-500 dark:text-neutral-400">
                Business Management System
              </p>
            </div>
          </div>
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#222222] dark:bg-[#22251e] text-[#b7f000] border border-transparent dark:border-[#2c3027] text-[11px] font-semibold shrink-0">
            <ShieldCheck className="w-3.5 h-3.5" />
            2FA Protected
          </span>
        </div>

        {needsEmailVerification && user ? (
          <div className="space-y-4">
            <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 text-amber-900 dark:text-amber-200 text-sm space-y-2">
              <div className="flex items-center gap-2 font-semibold">
                <ShieldAlert className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                <span>Verify Admin Email</span>
              </div>
              <p className="text-xs leading-relaxed">
                Your account (<strong>{user.email}</strong>) requires a verified email before
                accessing protected business records.
              </p>
            </div>
            {verificationSent && (
              <div className="flex items-center gap-2 text-xs text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/60 rounded-lg p-3">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>Verification link sent. After verifying, reload this page.</span>
              </div>
            )}
            <div className="flex flex-col gap-2">
              <button
                type="button"
                onClick={() => void handleResend()}
                className="w-full py-2.5 px-4 bg-[#b7f000] text-[#222222] font-semibold text-sm rounded-lg hover:bg-[#a5d900] transition-colors cursor-pointer"
              >
                Send Verification Email
              </button>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="w-full py-2.5 px-4 bg-[#222222] dark:bg-[#2c3027] text-white font-medium text-sm rounded-lg hover:bg-neutral-800 dark:hover:bg-[#383d32] transition-colors cursor-pointer"
              >
                I Have Verified — Refresh
              </button>
              <button
                type="button"
                onClick={() => void logout()}
                className="w-full py-2 px-4 text-xs font-medium text-neutral-600 dark:text-neutral-400 hover:text-[#222222] dark:hover:text-[#f3f4f0] cursor-pointer"
              >
                Sign out and switch account
              </button>
            </div>
          </div>
        ) : unauthorizedUser && user ? (
          <div className="space-y-4">
            <div className="p-4 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 text-red-900 dark:text-red-200 text-sm space-y-2">
              <div className="flex items-center gap-2 font-semibold">
                <ShieldAlert className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0" />
                <span>Administrator Access Required</span>
              </div>
              <p className="text-xs leading-relaxed">
                Signed in as <strong>{user.email}</strong>. This account is not registered as an
                authorized AYN Studios administrator.
              </p>
            </div>
            <button
              type="button"
              onClick={() => void logout()}
              className="w-full py-2.5 px-4 bg-[#222222] dark:bg-[#2c3027] text-white font-medium text-sm rounded-lg hover:bg-neutral-800 dark:hover:bg-[#383d32] transition-colors cursor-pointer"
            >
              Sign Out
            </button>
          </div>
        ) : twoFactorStatus === 'needs_setup' && user ? (
          <form onSubmit={handleSetupSubmit} className="space-y-5">
            <div>
              <div className="flex items-center gap-2 text-sm font-semibold text-[#222222] dark:text-[#f3f4f0]">
                <Smartphone className="w-4 h-4 text-[#b7f000] fill-[#222222] dark:fill-none" />
                <span>Set Up Admin Two-Factor Authentication</span>
              </div>
              <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-1 leading-relaxed">
                Welcome, <strong className="text-[#222222] dark:text-[#f3f4f0]">{user.email}</strong>. Scan the QR code below with Google Authenticator, Authy, or 1Password to secure administrator access.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center p-4 bg-[#f3f4f0] dark:bg-[#22251e] border border-[#e4e5df] dark:border-[#2c3027] rounded-xl">
              <div className="flex justify-center">
                {setupQrUrl ? (
                  <div className="bg-white p-2.5 rounded-xl border border-[#e4e5df] shadow-xs">
                    <img
                      src={setupQrUrl}
                      alt="2FA Authenticator QR Code"
                      className="w-40 h-40 block"
                    />
                  </div>
                ) : (
                  <div className="w-40 h-40 bg-white rounded-xl flex items-center justify-center text-xs text-neutral-500">
                    Generating QR...
                  </div>
                )}
              </div>

              <div className="space-y-2.5 text-xs">
                <div className="font-semibold text-[#222222] dark:text-[#f3f4f0]">
                  1. Scan or Enter Secret Key
                </div>
                <p className="text-neutral-500 dark:text-neutral-400 leading-relaxed">
                  If you cannot scan the QR code, enter this setup key manually into your authenticator app:
                </p>
                <div className="flex items-center gap-1.5">
                  <code className="flex-1 px-2.5 py-2 bg-white dark:bg-[#181a15] border border-[#e4e5df] dark:border-[#2c3027] rounded-lg font-mono text-[11px] break-all select-all text-[#222222] dark:text-[#b7f000]">
                    {setupSecret}
                  </code>
                  <button
                    type="button"
                    onClick={() => void handleCopySecret()}
                    className="p-2 bg-white dark:bg-[#181a15] border border-[#e4e5df] dark:border-[#2c3027] rounded-lg hover:bg-neutral-100 dark:hover:bg-[#2c3027] cursor-pointer shrink-0"
                    title="Copy secret key"
                  >
                    {copiedSecret ? (
                      <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>
              </div>
            </div>

            {/* Backup Recovery Codes */}
            <div className="p-4 bg-[#f3f4f0] dark:bg-[#22251e] border border-[#e4e5df] dark:border-[#2c3027] rounded-xl space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-semibold text-[#222222] dark:text-[#f3f4f0]">
                    2. Save Your Backup Recovery Codes
                  </div>
                  <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                    Each code works once if your authenticator device is unavailable.
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => void handleCopyCodes()}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium bg-white dark:bg-[#181a15] border border-[#e4e5df] dark:border-[#2c3027] rounded-md hover:bg-neutral-100 dark:hover:bg-[#2c3027] cursor-pointer"
                  >
                    {copiedCodes ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                    Copy
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadCodes}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium bg-[#222222] dark:bg-[#2c3027] text-white rounded-md hover:bg-neutral-800 cursor-pointer"
                  >
                    <Download className="w-3 h-3" />
                    Download
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                {setupCodes.map((code) => (
                  <div
                    key={code}
                    className="px-2 py-1.5 bg-white dark:bg-[#181a15] border border-[#e4e5df] dark:border-[#2c3027] rounded-md text-center font-mono text-xs text-[#222222] dark:text-[#f3f4f0] select-all"
                  >
                    {code}
                  </div>
                ))}
              </div>

              <label className="flex items-center gap-2 text-xs text-[#222222] dark:text-neutral-200 cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={savedBackupChecked}
                  onChange={(e) => setSavedBackupChecked(e.target.checked)}
                  className="rounded"
                />
                <span>I have safely stored these backup recovery codes.</span>
              </label>
            </div>

            {twoFactorError && (
              <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 text-red-800 dark:text-red-200 text-xs flex items-start gap-2">
                <AlertCircle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
                <span>{twoFactorError}</span>
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-[#222222] dark:text-neutral-200 mb-1.5">
                3. Enter 6-Digit Code from Authenticator App *
              </label>
              <input
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                required
                maxLength={6}
                value={totpCode}
                onChange={(e) => {
                  clearTwoFactorError();
                  setTotpCode(e.target.value.replace(/\D/g, '').slice(0, 6));
                }}
                placeholder="000000"
                className="w-full px-3.5 py-2.5 text-center font-mono tracking-[0.4em] text-lg bg-[#f3f4f0] dark:bg-[#22251e] border border-[#e4e5df] dark:border-[#2c3027] text-[#222222] dark:text-[#f3f4f0] rounded-lg focus:outline-none focus:border-[#222222] dark:focus:border-[#b7f000]"
              />
            </div>

            <div className="flex flex-col gap-2">
              <button
                type="submit"
                disabled={
                  submitting ||
                  !savedBackupChecked ||
                  totpCode.length !== 6 ||
                  twoFactorCooldownSeconds > 0
                }
                className="w-full py-2.5 px-4 bg-[#b7f000] text-[#222222] font-semibold text-sm rounded-lg hover:bg-[#a5d900] disabled:opacity-50 transition-colors cursor-pointer"
              >
                {submitting
                  ? 'Activating 2FA...'
                  : twoFactorCooldownSeconds > 0
                    ? `Wait ${twoFactorCooldownSeconds}s`
                    : 'Verify & Enable 2FA'}
              </button>
              <button
                type="button"
                onClick={() => void logout()}
                className="w-full py-2 px-4 text-xs font-medium text-neutral-600 dark:text-neutral-400 hover:text-[#222222] dark:hover:text-[#f3f4f0] cursor-pointer"
              >
                Sign out and switch account
              </button>
            </div>
          </form>
        ) : twoFactorStatus === 'needs_verify' && user ? (
          <form onSubmit={handleVerifySubmit} className="space-y-4">
            <div>
              <div className="flex items-center gap-2 font-display font-semibold text-lg text-[#222222] dark:text-[#f3f4f0]">
                <KeyRound className="w-4 h-4 text-[#b7f000] fill-[#222222] dark:fill-none" />
                <span>Two-Factor Verification</span>
              </div>
              <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-1 leading-relaxed">
                Signed in as <strong className="text-[#222222] dark:text-[#f3f4f0]">{user.email}</strong>. Enter your verification code to unlock the AYN Studios dashboard.
              </p>
            </div>

            {twoFactorError && (
              <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 text-red-800 dark:text-red-200 text-xs flex items-start gap-2">
                <AlertCircle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
                <span>{twoFactorError}</span>
              </div>
            )}

            {twoFactorCooldownSeconds > 0 && (
              <div className="p-3 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 text-amber-900 dark:text-amber-200 text-xs">
                Too many incorrect attempts. Please wait <strong>{twoFactorCooldownSeconds}s</strong> before retrying.
              </div>
            )}

            {!useRecoveryMode ? (
              <div>
                <label className="block text-xs font-medium text-[#222222] dark:text-neutral-200 mb-1.5">
                  6-Digit Authenticator Code
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  autoFocus
                  required
                  maxLength={6}
                  value={totpCode}
                  onChange={(e) => {
                    clearTwoFactorError();
                    setTotpCode(e.target.value.replace(/\D/g, '').slice(0, 6));
                  }}
                  placeholder="000000"
                  className="w-full px-3.5 py-2.5 text-center font-mono tracking-[0.4em] text-lg bg-[#f3f4f0] dark:bg-[#22251e] border border-[#e4e5df] dark:border-[#2c3027] text-[#222222] dark:text-[#f3f4f0] rounded-lg focus:outline-none focus:border-[#222222] dark:focus:border-[#b7f000]"
                />
              </div>
            ) : (
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-medium text-[#222222] dark:text-neutral-200">
                    Backup Recovery Code
                  </label>
                  <span className="text-[11px] font-mono text-neutral-500 dark:text-neutral-400">
                    {recoveryCodesRemaining} remaining
                  </span>
                </div>
                <input
                  type="text"
                  autoFocus
                  required
                  maxLength={16}
                  value={recoveryInput}
                  onChange={(e) => {
                    clearTwoFactorError();
                    setRecoveryInput(e.target.value.toUpperCase());
                  }}
                  placeholder="XXXX-XXXX"
                  className="w-full px-3.5 py-2.5 text-center font-mono tracking-widest text-base bg-[#f3f4f0] dark:bg-[#22251e] border border-[#e4e5df] dark:border-[#2c3027] text-[#222222] dark:text-[#f3f4f0] rounded-lg focus:outline-none focus:border-[#222222] dark:focus:border-[#b7f000]"
                />
              </div>
            )}

            <button
              type="submit"
              disabled={
                submitting ||
                twoFactorCooldownSeconds > 0 ||
                (!useRecoveryMode ? totpCode.length !== 6 : recoveryInput.trim().length < 6)
              }
              className="w-full py-2.5 px-4 bg-[#b7f000] text-[#222222] font-semibold text-sm rounded-lg hover:bg-[#a5d900] disabled:opacity-50 transition-colors cursor-pointer"
            >
              {submitting
                ? 'Verifying...'
                : twoFactorCooldownSeconds > 0
                  ? `Locked (${twoFactorCooldownSeconds}s)`
                  : 'Verify & Unlock Dashboard'}
            </button>

            <div className="flex items-center justify-between pt-1 text-xs">
              <button
                type="button"
                onClick={() => {
                  clearTwoFactorError();
                  setUseRecoveryMode((prev) => !prev);
                }}
                className="font-medium text-[#222222] dark:text-[#b7f000] hover:underline cursor-pointer"
              >
                {useRecoveryMode ? 'Use authenticator app code' : 'Use backup recovery code'}
              </button>
              <button
                type="button"
                onClick={() => void logout()}
                className="text-neutral-600 dark:text-neutral-400 hover:text-[#222222] dark:hover:text-[#f3f4f0] cursor-pointer"
              >
                Switch admin account
              </button>
            </div>
          </form>
        ) : (
          <>
            <div className="mb-6">
              <h2 className="font-display font-semibold text-lg text-[#222222] dark:text-[#f3f4f0]">
                Admin Sign In
              </h2>
              <p className="text-sm text-neutral-500 dark:text-neutral-400 mt-1">
                Administrator login with two-factor verification is required at startup.
              </p>
            </div>

            {authError && (
              <div className="mb-4 p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 text-red-800 dark:text-red-200 text-xs flex items-start gap-2">
                <AlertCircle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
                <span className="leading-relaxed">{authError}</span>
              </div>
            )}

            <form onSubmit={handleEmailSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-[#222222] dark:text-neutral-200 mb-1.5">
                  Username or Admin Email
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    required
                    autoComplete="username"
                    value={email}
                    onChange={(e) => {
                      clearAuthError();
                      setEmail(e.target.value);
                    }}
                    placeholder="admin or ayaanzakir12345@gmail.com"
                    className="w-full pl-9 pr-3 py-2.5 text-sm bg-[#f3f4f0] dark:bg-[#22251e] border border-[#e4e5df] dark:border-[#2c3027] text-[#222222] dark:text-[#f3f4f0] rounded-lg focus:outline-none focus:border-[#222222] dark:focus:border-[#b7f000] transition-colors"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#222222] dark:text-neutral-200 mb-1.5">
                  Password
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="password"
                    required
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => {
                      clearAuthError();
                      setPassword(e.target.value);
                    }}
                    placeholder="Enter admin password"
                    className="w-full pl-9 pr-3 py-2.5 text-sm bg-[#f3f4f0] dark:bg-[#22251e] border border-[#e4e5df] dark:border-[#2c3027] text-[#222222] dark:text-[#f3f4f0] rounded-lg focus:outline-none focus:border-[#222222] dark:focus:border-[#b7f000] transition-colors"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-2.5 px-4 bg-[#222222] dark:bg-[#2c3027] text-white font-semibold text-sm rounded-lg hover:bg-neutral-800 dark:hover:bg-[#383d32] disabled:opacity-50 transition-colors cursor-pointer"
              >
                {submitting ? 'Signing in...' : 'Sign In with Username / Password'}
              </button>
            </form>

            <div className="my-5 flex items-center gap-3">
              <div className="h-px flex-1 bg-[#e4e5df] dark:bg-[#2c3027]" />
              <span className="text-xs text-neutral-400">or</span>
              <div className="h-px flex-1 bg-[#e4e5df] dark:bg-[#2c3027]" />
            </div>

            <button
              type="button"
              disabled={submitting}
              onClick={() => void handleGoogleSignIn()}
              className="w-full py-2.5 px-4 bg-[#b7f000] text-[#222222] font-semibold text-sm rounded-lg hover:bg-[#a5d900] disabled:opacity-50 transition-colors flex items-center justify-center gap-2 cursor-pointer"
            >
              <span>Continue with Google Admin</span>
            </button>
          </>
        )}
      </div>
      <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-6">
        AYN Studios · Private Administrative Console
      </p>
    </div>
  );
}
