import { useEffect, useState } from 'react';
import { Check, Copy, KeyRound, Plus, RefreshCw, ShieldCheck, Trash2, Upload } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useBusinessData } from '../context/BusinessDataContext';
import { SUPPORTED_CURRENCIES, todayIsoDate } from '../lib/currency';
import {
  addAuthorizedAdmin,
  createExchangeRate,
  deleteExchangeRate,
  saveCompanySettings,
  updateExchangeRate,
  uploadCompanyLogo,
} from '../lib/firestoreService';
import {
  buildOtpAuthUri,
  generateBase32Secret,
  generateQrDataUrl,
  generateRecoveryCodes,
} from '../lib/totp';
import { BrandMark } from '../components/BrandMark';

export function SettingsPage() {
  const {
    user,
    hasPasswordProvider,
    linkAdminPassword,
    changeAdminPassword,
    recoveryCodesRemaining,
    regenerateBackupCodes,
    resetAuthenticatorSecret,
  } = useAuth();
  const { admins, settings, exchangeRates, showToast, requestConfirm } = useBusinessData();

  // Company & Commission Settings
  const [companyName, setCompanyName] = useState(settings.companyName);
  const [companyLogoUrl, setCompanyLogoUrl] = useState(settings.companyLogoUrl);
  const [businessEmail, setBusinessEmail] = useState(settings.businessEmail);
  const [defaultCurrency, setDefaultCurrency] = useState(settings.defaultCurrency);
  const [timeZone, setTimeZone] = useState(settings.timeZone);
  const [dateFormat, setDateFormat] = useState(settings.dateFormat);
  const [commissionMethod, setCommissionMethod] = useState(settings.commissionCalculationMethod);
  const [savingSettings, setSavingSettings] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);

  // Exchange Rate Form
  const [fromCurrency, setFromCurrency] = useState('EUR');
  const [toCurrency, setToCurrency] = useState(settings.defaultCurrency || 'USD');
  const [rateValue, setRateValue] = useState('1.10');
  const [effectiveDate, setEffectiveDate] = useState(todayIsoDate);
  const [rateNote, setRateNote] = useState('');
  const [savingRate, setSavingRate] = useState(false);

  // Admin Password Form
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [updatingPassword, setUpdatingPassword] = useState(false);

  // 2FA Management State
  const [regenCode, setRegenCode] = useState('');
  const [regeneratingCodes, setRegeneratingCodes] = useState(false);
  const [freshBackupCodes, setFreshBackupCodes] = useState([]);
  const [copiedFreshCodes, setCopiedFreshCodes] = useState(false);

  const [rotateOpen, setRotateOpen] = useState(false);
  const [rotateSecret, setRotateSecret] = useState('');
  const [rotateQrUrl, setRotateQrUrl] = useState('');
  const [rotateRecoveryCodes, setRotateRecoveryCodes] = useState([]);
  const [rotateCurrentCode, setRotateCurrentCode] = useState('');
  const [rotateNewCode, setRotateNewCode] = useState('');
  const [rotatingSecret, setRotatingSecret] = useState(false);

  // Add Admin Form
  const [newAdminUid, setNewAdminUid] = useState('');
  const [newAdminEmail, setNewAdminEmail] = useState('');
  const [newAdminName, setNewAdminName] = useState('');

  useEffect(() => {
    setCompanyName(settings.companyName);
    setCompanyLogoUrl(settings.companyLogoUrl);
    setBusinessEmail(settings.businessEmail);
    setDefaultCurrency(settings.defaultCurrency);
    setTimeZone(settings.timeZone);
    setDateFormat(settings.dateFormat);
    setCommissionMethod(settings.commissionCalculationMethod);
    setToCurrency(settings.defaultCurrency);
  }, [settings]);

  const handleSaveSettings = async (e) => {
    e.preventDefault();
    setSavingSettings(true);
    try {
      await saveCompanySettings({
        companyName,
        companyLogoUrl,
        businessEmail,
        defaultCurrency,
        timeZone,
        dateFormat,
        commissionCalculationMethod: commissionMethod,
      });
      showToast('Company and commission settings saved to Firestore.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to save settings.', 'error');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleLogoUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingLogo(true);
    try {
      const url = await uploadCompanyLogo(file);
      setCompanyLogoUrl(url);
      await saveCompanySettings({
        companyName,
        companyLogoUrl: url,
        businessEmail,
        defaultCurrency,
        timeZone,
        dateFormat,
        commissionCalculationMethod: commissionMethod,
      });
      showToast('Company logo updated.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Logo upload failed.', 'error');
    } finally {
      setUploadingLogo(false);
    }
  };

  const handleAddRate = async (e) => {
    e.preventDefault();
    const num = Number(rateValue);
    if (Number.isNaN(num) || num <= 0) {
      showToast('Exchange rate must be positive.', 'error');
      return;
    }
    if (fromCurrency === toCurrency) {
      showToast('Source and target currencies must differ.', 'error');
      return;
    }
    setSavingRate(true);
    try {
      await createExchangeRate({
        fromCurrency,
        toCurrency,
        rate: num,
        effectiveDate,
        note: rateNote || 'Admin defined exchange rate',
        isActive: true,
      });
      setRateNote('');
      showToast(
        `Added rate: 1 ${fromCurrency} = ${num} ${toCurrency} (effective ${effectiveDate}). Historical transactions remain preserved.`
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to add exchange rate.', 'error');
    } finally {
      setSavingRate(false);
    }
  };

  const handlePasswordChange = async (e) => {
    e.preventDefault();
    if (newPassword.length < 6) {
      showToast('New password must be at least 6 characters.', 'error');
      return;
    }
    if (newPassword !== confirmPassword) {
      showToast('Passwords do not match.', 'error');
      return;
    }
    setUpdatingPassword(true);
    try {
      if (hasPasswordProvider) {
        await changeAdminPassword(currentPassword, newPassword);
        showToast('Admin password updated.');
      } else {
        await linkAdminPassword(newPassword);
        showToast('Password linked! You can now sign in with username "admin" or your email.');
      }
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to update password.', 'error');
    } finally {
      setUpdatingPassword(false);
    }
  };

  const handleRegenerateCodes = async (e) => {
    e.preventDefault();
    setRegeneratingCodes(true);
    try {
      const codes = await regenerateBackupCodes(regenCode);
      setFreshBackupCodes(codes);
      setRegenCode('');
      showToast('Generated 8 new backup recovery codes. Save them securely.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to regenerate codes.', 'error');
    } finally {
      setRegeneratingCodes(false);
    }
  };

  const openRotateAuthenticator = async () => {
    const nextSecret = generateBase32Secret();
    const nextCodes = generateRecoveryCodes(8);
    setRotateSecret(nextSecret);
    setRotateRecoveryCodes(nextCodes);
    setRotateCurrentCode('');
    setRotateNewCode('');
    setRotateOpen(true);

    try {
      const uri = buildOtpAuthUri({
        secret: nextSecret,
        accountName: user?.email || 'admin@aynstudios.com',
        issuer: 'AYN Studios',
      });
      const qr = await generateQrDataUrl(uri);
      setRotateQrUrl(qr);
    } catch {
      setRotateQrUrl('');
    }
  };

  const handleRotateSubmit = async (e) => {
    e.preventDefault();
    setRotatingSecret(true);
    try {
      await resetAuthenticatorSecret({
        currentCode: rotateCurrentCode,
        newSecret: rotateSecret,
        newCode: rotateNewCode,
        newRecoveryCodes: rotateRecoveryCodes,
      });
      setFreshBackupCodes(rotateRecoveryCodes);
      setRotateOpen(false);
      showToast('2FA Authenticator key rotated successfully. Save your new recovery codes.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to rotate 2FA key.', 'error');
    } finally {
      setRotatingSecret(false);
    }
  };

  const handleAddAdmin = async (e) => {
    e.preventDefault();
    try {
      await addAuthorizedAdmin({
        uid: newAdminUid,
        email: newAdminEmail,
        displayName: newAdminName,
      });
      setNewAdminUid('');
      setNewAdminEmail('');
      setNewAdminName('');
      showToast('Authorized admin added.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to add admin.', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display font-bold text-xl text-[#222222] dark:text-[#f3f4f0]">
          Settings
        </h2>
        <p className="text-sm text-neutral-500 dark:text-neutral-400">
          Configure AYN Studios branding, default currency, commission calculation method, exchange rates, and 2FA security.
        </p>
      </div>

      {/* Active Configuration Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-[#b7f000] border border-[#a5d900] rounded-xl p-4">
          <div className="text-xs font-semibold uppercase tracking-wider text-[#222222]/80">
            Base Business Currency
          </div>
          <div className="font-display font-bold text-xl text-[#222222] mt-1 font-mono tabular-nums">
            {settings.defaultCurrency}
          </div>
        </div>
        <div className="bg-white dark:bg-[#181a15] border border-[#e4e5df] dark:border-[#2c3027] rounded-xl p-4">
          <div className="text-xs font-medium uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
            Active Commission Model
          </div>
          <div className="font-display font-bold text-lg text-[#222222] dark:text-[#f3f4f0] mt-1">
            {settings.commissionCalculationMethod === 'project_value'
              ? 'Method A — Project Value'
              : 'Method B — Payment Received'}
          </div>
        </div>
        <div className="bg-[#222222] dark:bg-[#1e211a] text-white border border-[#222222] dark:border-[#2c3027] border-t-4 border-t-[#b7f000] dark:border-t-[#b7f000] rounded-xl p-4">
          <div className="text-xs font-medium uppercase tracking-wider text-neutral-300">
            Active Exchange Rates
          </div>
          <div className="font-display font-bold text-xl text-[#b7f000] mt-1 font-mono tabular-nums">
            {exchangeRates.filter((r) => r.isActive).length}
          </div>
        </div>
      </div>

      {/* Company & Commission Settings */}
      <form
        onSubmit={handleSaveSettings}
        className="bg-white dark:bg-[#181a15] border border-[#e4e5df] dark:border-[#2c3027] rounded-xl p-6 space-y-6"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-[#e4e5df] dark:border-[#2c3027]">
          <div className="flex items-center gap-4">
            <BrandMark logoUrl={companyLogoUrl} companyName={companyName} size={56} />
            <div>
              <div className="text-sm font-semibold text-[#222222] dark:text-[#f3f4f0]">
                Company Logo
              </div>
              <p className="text-xs text-neutral-500 dark:text-neutral-400">
                Displayed in the sidebar and on all exported employee PDF statements.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <label className="inline-flex items-center gap-2 px-3.5 py-2 bg-[#f3f4f0] dark:bg-[#22251e] hover:bg-neutral-200 dark:hover:bg-[#2c3027] text-[#222222] dark:text-[#f3f4f0] text-xs font-semibold rounded-lg cursor-pointer">
              <Upload className="w-3.5 h-3.5" />
              <span>{uploadingLogo ? 'Uploading...' : 'Upload Logo'}</span>
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={(e) => void handleLogoUpload(e)}
                className="hidden"
              />
            </label>
            {companyLogoUrl && (
              <button
                type="button"
                onClick={() => setCompanyLogoUrl('')}
                className="px-3 py-2 text-xs text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-lg cursor-pointer"
              >
                Remove
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-medium text-[#222222] dark:text-neutral-200 mb-1">
              Company Name *
            </label>
            <input
              type="text"
              required
              maxLength={120}
              value={companyName}
              onChange={(e) => setCompanyName(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-[#f3f4f0] dark:bg-[#22251e] border border-[#e4e5df] dark:border-[#2c3027] text-[#222222] dark:text-[#f3f4f0] rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#222222] dark:text-neutral-200 mb-1">
              Business Email
            </label>
            <input
              type="email"
              maxLength={254}
              value={businessEmail}
              onChange={(e) => setBusinessEmail(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-[#f3f4f0] dark:bg-[#22251e] border border-[#e4e5df] dark:border-[#2c3027] text-[#222222] dark:text-[#f3f4f0] rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#222222] dark:text-neutral-200 mb-1">
              Default Business Currency *
            </label>
            <select
              value={defaultCurrency}
              onChange={(e) => setDefaultCurrency(e.target.value)}
              className="w-full px-3 py-2 text-sm font-mono bg-[#f3f4f0] dark:bg-[#22251e] border border-[#e4e5df] dark:border-[#2c3027] text-[#222222] dark:text-[#f3f4f0] rounded-lg"
            >
              {SUPPORTED_CURRENCIES.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.code} — {c.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-[#222222] dark:text-neutral-200 mb-1">
              Time Zone
            </label>
            <input
              type="text"
              maxLength={80}
              value={timeZone}
              onChange={(e) => setTimeZone(e.target.value)}
              className="w-full px-3 py-2 text-sm font-mono bg-[#f3f4f0] dark:bg-[#22251e] border border-[#e4e5df] dark:border-[#2c3027] text-[#222222] dark:text-[#f3f4f0] rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#222222] dark:text-neutral-200 mb-1">
              Date Format
            </label>
            <select
              value={dateFormat}
              onChange={(e) => setDateFormat(e.target.value)}
              className="w-full px-3 py-2 text-sm font-mono bg-[#f3f4f0] dark:bg-[#22251e] border border-[#e4e5df] dark:border-[#2c3027] text-[#222222] dark:text-[#f3f4f0] rounded-lg"
            >
              <option value="YYYY-MM-DD">YYYY-MM-DD</option>
              <option value="DD/MM/YYYY">DD/MM/YYYY</option>
              <option value="MM/DD/YYYY">MM/DD/YYYY</option>
              <option value="DD MMM YYYY">DD MMM YYYY</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-[#222222] dark:text-neutral-200 mb-1">
              Default Commission Calculation Method
            </label>
            <select
              value={commissionMethod}
              onChange={(e) => setCommissionMethod(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-[#f3f4f0] dark:bg-[#22251e] border border-[#e4e5df] dark:border-[#2c3027] text-[#222222] dark:text-[#f3f4f0] rounded-lg"
            >
              <option value="project_value">Method A — Project Value Based</option>
              <option value="payment_received">Method B — Payment Received Based</option>
            </select>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2">
          <p className="text-xs text-neutral-500 dark:text-neutral-400">
            Changing default commission method applies to new projects; existing projects keep their snapshot.
          </p>
          <button
            type="submit"
            disabled={savingSettings}
            className="w-full sm:w-auto px-5 py-2.5 bg-[#b7f000] text-[#222222] text-sm font-semibold rounded-lg hover:bg-[#a5d900] disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
          >
            {savingSettings ? 'Saving...' : 'Save Settings'}
          </button>
        </div>
      </form>

      {/* Multi-Currency Exchange Rates */}
      <div className="bg-white dark:bg-[#181a15] border border-[#e4e5df] dark:border-[#2c3027] rounded-xl p-6 space-y-5">
        <div>
          <h3 className="font-display font-semibold text-base text-[#222222] dark:text-[#f3f4f0]">
            Multi-Currency Exchange Rates
          </h3>
          <p className="text-xs text-neutral-500 dark:text-neutral-400">
            Define conversion rates by effective date. Existing transactions store their rate snapshot so historical reports never mutate.
          </p>
        </div>

        <form onSubmit={handleAddRate} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end">
          <div>
            <label className="block text-xs font-medium text-[#222222] dark:text-neutral-200 mb-1">
              From
            </label>
            <select
              value={fromCurrency}
              onChange={(e) => setFromCurrency(e.target.value)}
              className="w-full px-2.5 py-2 text-xs font-mono bg-[#f3f4f0] dark:bg-[#22251e] border border-[#e4e5df] dark:border-[#2c3027] text-[#222222] dark:text-[#f3f4f0] rounded-lg"
            >
              {SUPPORTED_CURRENCIES.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.code}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-[#222222] dark:text-neutral-200 mb-1">
              To
            </label>
            <select
              value={toCurrency}
              onChange={(e) => setToCurrency(e.target.value)}
              className="w-full px-2.5 py-2 text-xs font-mono bg-[#f3f4f0] dark:bg-[#22251e] border border-[#e4e5df] dark:border-[#2c3027] text-[#222222] dark:text-[#f3f4f0] rounded-lg"
            >
              {SUPPORTED_CURRENCIES.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.code}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-[#222222] dark:text-neutral-200 mb-1">
              Rate (1 From = X To)
            </label>
            <input
              type="number"
              required
              min="0.000001"
              step="any"
              value={rateValue}
              onChange={(e) => setRateValue(e.target.value)}
              className="w-full px-2.5 py-2 text-xs font-mono bg-[#f3f4f0] dark:bg-[#22251e] border border-[#e4e5df] dark:border-[#2c3027] text-[#222222] dark:text-[#f3f4f0] rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#222222] dark:text-neutral-200 mb-1">
              Effective Date
            </label>
            <input
              type="date"
              required
              value={effectiveDate}
              onChange={(e) => setEffectiveDate(e.target.value)}
              className="w-full px-2.5 py-2 text-xs font-mono bg-[#f3f4f0] dark:bg-[#22251e] border border-[#e4e5df] dark:border-[#2c3027] text-[#222222] dark:text-[#f3f4f0] rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#222222] dark:text-neutral-200 mb-1">
              Note
            </label>
            <input
              type="text"
              maxLength={300}
              value={rateNote}
              onChange={(e) => setRateNote(e.target.value)}
              placeholder="Optional note"
              className="w-full px-2.5 py-2 text-xs bg-[#f3f4f0] dark:bg-[#22251e] border border-[#e4e5df] dark:border-[#2c3027] text-[#222222] dark:text-[#f3f4f0] rounded-lg"
            />
          </div>
          <button
            type="submit"
            disabled={savingRate}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-2 bg-[#222222] dark:bg-[#2c3027] text-white text-xs font-semibold rounded-lg hover:bg-neutral-800 dark:hover:bg-[#383d32] cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Rate
          </button>
        </form>

        <div className="border border-[#e4e5df] dark:border-[#2c3027] rounded-lg overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#f3f4f0] dark:bg-[#22251e] text-neutral-600 dark:text-neutral-400 border-b border-[#e4e5df] dark:border-[#2c3027]">
              <tr>
                <th className="py-2.5 px-3">Pair</th>
                <th className="py-2.5 px-3 text-right">Rate</th>
                <th className="py-2.5 px-3">Effective Date</th>
                <th className="py-2.5 px-3">Note</th>
                <th className="py-2.5 px-3">Status</th>
                <th className="py-2.5 px-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#e4e5df] dark:divide-[#2c3027]">
              {exchangeRates.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-5 text-center text-neutral-500 dark:text-neutral-400">
                    No custom exchange rates defined yet. Identical currency pairs default to 1.0.
                  </td>
                </tr>
              ) : (
                exchangeRates.map((r) => (
                  <tr key={r.id}>
                    <td className="py-2.5 px-3 font-mono font-semibold">
                      1 {r.fromCurrency} → {r.toCurrency}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono">{r.rate}</td>
                    <td className="py-2.5 px-3 font-mono">{r.effectiveDate}</td>
                    <td className="py-2.5 px-3 text-neutral-600 dark:text-neutral-400">
                      {r.note || '—'}
                    </td>
                    <td className="py-2.5 px-3">
                      <button
                        type="button"
                        onClick={() => void updateExchangeRate(r, { isActive: !r.isActive })}
                        className={`text-xs font-medium cursor-pointer ${
                          r.isActive
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-neutral-400 dark:text-neutral-500'
                        }`}
                      >
                        {r.isActive ? 'Active' : 'Archived'}
                      </button>
                    </td>
                    <td className="py-2.5 px-3 text-right">
                      <button
                        type="button"
                        onClick={async () => {
                          const ok = await requestConfirm({
                            title: 'Delete exchange rate?',
                            message: 'Historical transactions retain their saved rate snapshots.',
                            confirmLabel: 'Delete',
                            danger: true,
                          });
                          if (ok) await deleteExchangeRate(r.id);
                        }}
                        className="p-1 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 rounded cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Two-Factor Authentication (2FA) Security Panel */}
      <div className="bg-white dark:bg-[#181a15] border border-[#e4e5df] dark:border-[#2c3027] rounded-xl p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#e4e5df] dark:border-[#2c3027]">
          <div className="flex items-start gap-3">
            <div className="p-2 rounded-lg bg-[#b7f000] text-[#222222] shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-display font-semibold text-base text-[#222222] dark:text-[#f3f4f0]">
                Two-Factor Authentication (2FA)
              </h3>
              <p className="text-xs text-neutral-500 dark:text-neutral-400">
                Authenticator verification is enforced on every startup for{' '}
                <strong className="text-[#222222] dark:text-[#f3f4f0]">{user?.email}</strong>.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <span className="px-2.5 py-1 rounded-md bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/60 text-emerald-700 dark:text-emerald-300 text-xs font-semibold">
              2FA Active
            </span>
            <span className="px-2.5 py-1 rounded-md bg-[#f3f4f0] dark:bg-[#22251e] border border-[#e4e5df] dark:border-[#2c3027] text-xs font-mono">
              {recoveryCodesRemaining} backup codes left
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <form onSubmit={handleRegenerateCodes} className="space-y-3">
            <div className="text-xs font-semibold text-[#222222] dark:text-[#f3f4f0] flex items-center gap-1.5">
              <KeyRound className="w-3.5 h-3.5" />
              Regenerate Backup Recovery Codes
            </div>
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              Enter your current 6-digit authenticator code to invalidate old backup codes and create 8 fresh ones.
            </p>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                inputMode="numeric"
                required
                maxLength={6}
                placeholder="Current 6-digit code"
                value={regenCode}
                onChange={(e) => setRegenCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                className="flex-1 px-3 py-2 text-sm font-mono bg-[#f3f4f0] dark:bg-[#22251e] border border-[#e4e5df] dark:border-[#2c3027] text-[#222222] dark:text-[#f3f4f0] rounded-lg"
              />
              <button
                type="submit"
                disabled={regeneratingCodes || regenCode.length !== 6}
                className="px-4 py-2 bg-[#222222] dark:bg-[#2c3027] text-white text-xs font-semibold rounded-lg hover:bg-neutral-800 dark:hover:bg-[#383d32] disabled:opacity-50 cursor-pointer whitespace-nowrap"
              >
                {regeneratingCodes ? 'Generating...' : 'Regenerate Codes'}
              </button>
            </div>
          </form>

          <div className="space-y-3">
            <div className="text-xs font-semibold text-[#222222] dark:text-[#f3f4f0] flex items-center gap-1.5">
              <RefreshCw className="w-3.5 h-3.5" />
              Rotate Authenticator Key
            </div>
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              Switching phones? Generate a new QR key and verify both your current and new authenticator codes.
            </p>
            <button
              type="button"
              onClick={() => (rotateOpen ? setRotateOpen(false) : void openRotateAuthenticator())}
              className="px-4 py-2 bg-[#b7f000] text-[#222222] text-xs font-semibold rounded-lg hover:bg-[#a5d900] cursor-pointer"
            >
              {rotateOpen ? 'Cancel Rotation' : 'Set Up New Authenticator Device'}
            </button>
          </div>
        </div>

        {freshBackupCodes.length > 0 && (
          <div className="p-4 bg-[#f3f4f0] dark:bg-[#22251e] border border-[#e4e5df] dark:border-[#2c3027] rounded-xl space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[#222222] dark:text-[#f3f4f0]">
                New Backup Recovery Codes (Shown Once)
              </span>
              <button
                type="button"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(freshBackupCodes.join('\n'));
                    setCopiedFreshCodes(true);
                    setTimeout(() => setCopiedFreshCodes(false), 2000);
                  } catch {
                    // ignore
                  }
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium bg-white dark:bg-[#181a15] border border-[#e4e5df] dark:border-[#2c3027] rounded-md cursor-pointer"
              >
                {copiedFreshCodes ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                Copy All
              </button>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {freshBackupCodes.map((c) => (
                <div
                  key={c}
                  className="px-2.5 py-1.5 bg-white dark:bg-[#181a15] border border-[#e4e5df] dark:border-[#2c3027] rounded-md text-center font-mono text-xs select-all"
                >
                  {c}
                </div>
              ))}
            </div>
          </div>
        )}

        {rotateOpen && (
          <form
            onSubmit={handleRotateSubmit}
            className="p-4 bg-[#f3f4f0] dark:bg-[#22251e] border border-[#e4e5df] dark:border-[#2c3027] rounded-xl space-y-4"
          >
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-center">
              <div className="flex justify-center">
                {rotateQrUrl ? (
                  <div className="bg-white p-2 rounded-lg border border-[#e4e5df]">
                    <img src={rotateQrUrl} alt="New 2FA QR Code" className="w-36 h-36" />
                  </div>
                ) : null}
              </div>
              <div className="md:col-span-2 space-y-3">
                <div>
                  <div className="text-xs font-semibold mb-1">New Setup Secret Key</div>
                  <code className="block px-3 py-2 bg-white dark:bg-[#181a15] border border-[#e4e5df] dark:border-[#2c3027] rounded-lg font-mono text-xs break-all select-all text-[#222222] dark:text-[#b7f000]">
                    {rotateSecret}
                  </code>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium mb-1">
                      Current Authenticator Code *
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      required
                      maxLength={6}
                      placeholder="Old 6-digit code"
                      value={rotateCurrentCode}
                      onChange={(e) =>
                        setRotateCurrentCode(e.target.value.replace(/\D/g, '').slice(0, 6))
                      }
                      className="w-full px-3 py-2 text-sm font-mono bg-white dark:bg-[#181a15] border border-[#e4e5df] dark:border-[#2c3027] rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1">
                      New Authenticator Code *
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      required
                      maxLength={6}
                      placeholder="New 6-digit code"
                      value={rotateNewCode}
                      onChange={(e) =>
                        setRotateNewCode(e.target.value.replace(/\D/g, '').slice(0, 6))
                      }
                      className="w-full px-3 py-2 text-sm font-mono bg-white dark:bg-[#181a15] border border-[#e4e5df] dark:border-[#2c3027] rounded-lg"
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={
                    rotatingSecret ||
                    rotateCurrentCode.length !== 6 ||
                    rotateNewCode.length !== 6
                  }
                  className="px-4 py-2 bg-[#b7f000] text-[#222222] text-xs font-semibold rounded-lg hover:bg-[#a5d900] disabled:opacity-50 cursor-pointer"
                >
                  {rotatingSecret ? 'Updating 2FA Key...' : 'Confirm & Switch Authenticator'}
                </button>
              </div>
            </div>
          </form>
        )}
      </div>

      {/* Admin Security & Account Settings */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white dark:bg-[#181a15] border border-[#e4e5df] dark:border-[#2c3027] rounded-xl p-6 space-y-4">
          <div>
            <h3 className="font-display font-semibold text-base text-[#222222] dark:text-[#f3f4f0]">
              {hasPasswordProvider
                ? 'Change Admin Password'
                : 'Set Admin Password (Username / Email Login)'}
            </h3>
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              Username <strong className="text-[#222222] dark:text-[#f3f4f0]">admin</strong> · Signed in as{' '}
              <strong className="text-[#222222] dark:text-[#f3f4f0]">{user?.email}</strong>
            </p>
            {!hasPasswordProvider && (
              <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-1">
                Enable <strong>Email/Password</strong> under Firebase Console → Authentication → Sign-in method, then set your password here to sign in with username <strong>admin</strong>.
              </p>
            )}
          </div>
          <form onSubmit={handlePasswordChange} className="space-y-3">
            {hasPasswordProvider && (
              <input
                type="password"
                required
                placeholder="Current password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-[#f3f4f0] dark:bg-[#22251e] border border-[#e4e5df] dark:border-[#2c3027] text-[#222222] dark:text-[#f3f4f0] rounded-lg"
              />
            )}
            <input
              type="password"
              required
              placeholder="New password (min 6 chars)"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-[#f3f4f0] dark:bg-[#22251e] border border-[#e4e5df] dark:border-[#2c3027] text-[#222222] dark:text-[#f3f4f0] rounded-lg"
            />
            <input
              type="password"
              required
              placeholder="Confirm new password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-[#f3f4f0] dark:bg-[#22251e] border border-[#e4e5df] dark:border-[#2c3027] text-[#222222] dark:text-[#f3f4f0] rounded-lg"
            />
            <button
              type="submit"
              disabled={updatingPassword}
              className="px-4 py-2 bg-[#222222] dark:bg-[#2c3027] text-white text-xs font-semibold rounded-lg hover:bg-neutral-800 dark:hover:bg-[#383d32] cursor-pointer"
            >
              {updatingPassword
                ? 'Saving...'
                : hasPasswordProvider
                  ? 'Update Password'
                  : 'Set Admin Password'}
            </button>
          </form>
        </div>

        <div className="bg-white dark:bg-[#181a15] border border-[#e4e5df] dark:border-[#2c3027] rounded-xl p-6 space-y-4">
          <div>
            <h3 className="font-display font-semibold text-base text-[#222222] dark:text-[#f3f4f0]">
              Authorized Administrators
            </h3>
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              Only verified accounts listed here can read or write AYN Studios Firestore collections.
            </p>
          </div>
          <div className="space-y-2 max-h-36 overflow-y-auto">
            {admins.map((a) => (
              <div
                key={a.id}
                className="flex items-center justify-between text-xs p-2.5 bg-[#f3f4f0] dark:bg-[#22251e] rounded-lg"
              >
                <div>
                  <div className="font-semibold text-[#222222] dark:text-[#f3f4f0]">
                    {a.displayName}
                  </div>
                  <div className="text-neutral-500 dark:text-neutral-400">{a.email}</div>
                </div>
                <span className="font-mono text-[11px] text-neutral-500 dark:text-neutral-400">
                  {a.uid.slice(0, 10)}…
                </span>
              </div>
            ))}
          </div>
          <form onSubmit={handleAddAdmin} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 pt-2">
            <input
              type="text"
              required
              placeholder="Firebase UID"
              value={newAdminUid}
              onChange={(e) => setNewAdminUid(e.target.value)}
              className="px-2.5 py-1.5 text-xs font-mono bg-[#f3f4f0] dark:bg-[#22251e] border border-[#e4e5df] dark:border-[#2c3027] text-[#222222] dark:text-[#f3f4f0] rounded-lg"
            />
            <input
              type="email"
              required
              placeholder="Admin Email"
              value={newAdminEmail}
              onChange={(e) => setNewAdminEmail(e.target.value)}
              className="px-2.5 py-1.5 text-xs bg-[#f3f4f0] dark:bg-[#22251e] border border-[#e4e5df] dark:border-[#2c3027] text-[#222222] dark:text-[#f3f4f0] rounded-lg"
            />
            <div className="flex gap-2 sm:col-span-2 lg:col-span-1">
              <input
                type="text"
                required
                placeholder="Name"
                value={newAdminName}
                onChange={(e) => setNewAdminName(e.target.value)}
                className="w-full px-2.5 py-1.5 text-xs bg-[#f3f4f0] dark:bg-[#22251e] border border-[#e4e5df] dark:border-[#2c3027] text-[#222222] dark:text-[#f3f4f0] rounded-lg"
              />
              <button
                type="submit"
                className="px-3 py-1.5 bg-[#222222] dark:bg-[#2c3027] hover:bg-neutral-800 dark:hover:bg-[#383d32] text-white text-xs font-semibold rounded-lg shrink-0 cursor-pointer"
              >
                Add
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
