import React, { useEffect, useRef, useState } from 'react';
import { ConfirmationResult, RecaptchaVerifier, signInWithPhoneNumber } from 'firebase/auth';
import {
  AlertCircle,
  CheckCircle2,
  KeyRound,
  Lock,
  Mail,
  Phone,
  ShieldCheck,
  User as UserIcon,
  X,
} from 'lucide-react';
import { auth } from '../lib/firebase';
import { useAuth } from '../context/AuthContext';
import { validateEthiopianPhone } from '../lib/contentModeration';
import { Language } from '../types/marketplace';
import { EmaLogo } from './EmaLogo';

interface BuyerAuthPanelProps {
  lang: Language;
  initialMode?: 'register' | 'login' | 'reset';
  isModal?: boolean;
  onClose?: () => void;
  onSuccessRedirectHome: () => void;
  onNotify: (msg: string) => void;
}

export const BuyerAuthPanel: React.FC<BuyerAuthPanelProps> = ({
  lang,
  initialMode = 'register',
  isModal = false,
  onClose,
  onSuccessRedirectHome,
  onNotify,
}) => {
  const {
    signInWithGoogle,
    registerBuyerWithEmail,
    signInWithEmail,
    sendPasswordReset,
    setRegistrationInProgress,
    signingIn,
    authError,
    clearAuthError,
  } = useAuth();

  const [mode, setMode] = useState<'register' | 'login' | 'reset'>(initialMode);
  const [firstName, setFirstName] = useState('');
  const [fatherName, setFatherName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);
  const [resetSent, setResetSent] = useState(false);

  // Firebase Phone OTP verification state
  const [otpSending, setOtpSending] = useState(false);
  const [otpConfirmResult, setOtpConfirmResult] = useState<ConfirmationResult | null>(null);
  const [otpCode, setOtpCode] = useState('');
  const [phoneVerified, setPhoneVerified] = useState(false);
  const [otpInfo, setOtpInfo] = useState<string | null>(null);
  const recaptchaRef = useRef<RecaptchaVerifier | null>(null);
  const recaptchaContainerId = useRef(`ema-recaptcha-${Math.random().toString(36).slice(2, 8)}`).current;

  useEffect(() => {
    setMode(initialMode);
  }, [initialMode]);

  useEffect(() => {
    return () => {
      setRegistrationInProgress(false);
      if (recaptchaRef.current) {
        try {
          recaptchaRef.current.clear();
        } catch {
          // ignore
        }
        recaptchaRef.current = null;
      }
    };
  }, [setRegistrationInProgress]);

  const switchMode = (next: 'register' | 'login' | 'reset') => {
    setMode(next);
    setLocalError(null);
    setResetSent(false);
    clearAuthError();
  };

  const handleSendPhoneOtp = async () => {
    setLocalError(null);
    setOtpInfo(null);
    const check = validateEthiopianPhone(phone);
    if (!check.valid) {
      setLocalError(
        lang === 'am'
          ? 'እባክዎ ትክክለኛ የኢትዮጵያ ስልክ ቁጥር ያስገቡ (ለምሳሌ +251 911 234 567 ወይም 0911234567)'
          : 'Enter a valid Ethiopian mobile number (e.g. +251911234567 or 0911234567).'
      );
      return;
    }

    setOtpSending(true);
    try {
      if (!recaptchaRef.current) {
        recaptchaRef.current = new RecaptchaVerifier(auth, recaptchaContainerId, {
          size: 'invisible',
        });
      }
      const confirmation = await signInWithPhoneNumber(auth, check.normalized, recaptchaRef.current);
      setOtpConfirmResult(confirmation);
      setOtpInfo(
        lang === 'am'
          ? `የ6 አሃዝ የማረጋገጫ ኮድ ወደ ${check.normalized} ተልኳል።`
          : `A 6-digit verification code was sent to ${check.normalized}.`
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.includes('operation-not-allowed') || msg.includes('billing') || msg.includes('captcha')) {
        setOtpInfo(
          lang === 'am'
            ? 'የስልክ OTP በFirebase Console → Authentication → Sign-in method → Phone ሲነቃ ይሰራል። አሁን በኢሜል እና ይለፍ ቃል ምዝገባዎን መቀጠል ይችላሉ።'
            : 'Firebase Phone OTP requires enabling "Phone" in Firebase Console → Authentication → Sign-in method. You can still complete registration right now with your validated Ethiopian phone, email, and password.'
        );
      } else {
        setOtpInfo(msg || 'Unable to send SMS OTP in this preview environment.');
      }
    } finally {
      setOtpSending(false);
    }
  };

  const handleVerifyOtp = async () => {
    if (!otpConfirmResult || otpCode.trim().length < 6) return;
    setLocalError(null);
    setRegistrationInProgress(true);
    try {
      await otpConfirmResult.confirm(otpCode.trim());
      setPhoneVerified(true);
      setOtpInfo(lang === 'am' ? 'ስልክ ቁጥርዎ በተሳካ ሁኔታ ተረጋግጧል!' : 'Phone number verified via SMS OTP!');
    } catch {
      setRegistrationInProgress(false);
      setLocalError(lang === 'am' ? 'የOTP ኮድ ትክክል አይደለም።' : 'Invalid OTP code. Please try again.');
    }
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    clearAuthError();

    if (firstName.trim().length < 2) {
      setLocalError(lang === 'am' ? 'እባክዎ የመጀመሪያ ስምዎን ያስገቡ።' : 'Please enter your First Name (at least 2 characters).');
      return;
    }
    if (fatherName.trim().length < 2) {
      setLocalError(lang === 'am' ? 'እባክዎ የአባት ስምዎን ያስገቡ።' : "Please enter your Father's Name (at least 2 characters).");
      return;
    }
    const phoneCheck = validateEthiopianPhone(phone);
    if (!phoneCheck.valid) {
      setLocalError(
        lang === 'am'
          ? 'ትክክለኛ የኢትዮጵያ ስልክ ቁጥር ያስገቡ (+2519... ወይም 09... / 07...)'
          : 'Please enter a valid Ethiopian phone number (+2519..., 09..., or 07...).'
      );
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setLocalError(lang === 'am' ? 'እባክዎ ትክክለኛ የኢሜል አድራሻ ያስገቡ።' : 'Please enter a valid Email Address.');
      return;
    }
    if (password.length < 6) {
      setLocalError(lang === 'am' ? 'የይለፍ ቃል ቢያንስ 6 ፊደላት ሊኖረው ይገባል።' : 'Password must be at least 6 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setLocalError(lang === 'am' ? 'የይለፍ ቃሎቹ አይዛመዱም።' : 'Password and Confirm Password do not match.');
      return;
    }

    try {
      await registerBuyerWithEmail({
        firstName: firstName.trim(),
        fatherName: fatherName.trim(),
        phone: phoneCheck.normalized,
        email: email.trim(),
        password,
        phoneVerified,
      });
      onNotify(
        lang === 'am'
          ? 'የገዢ መለያዎ በተሳካ ሁኔታ ተፈጥሯል! ወደ ዋናው ገጽ ተዛውረዋል።'
          : 'Welcome to EMA! Your buyer account has been created.'
      );
      onSuccessRedirectHome();
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Registration failed.');
    }
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    clearAuthError();
    if (!email.trim() || !password) {
      setLocalError(lang === 'am' ? 'ኢሜል እና የይለፍ ቃል ያስገቡ።' : 'Enter both your email address and password.');
      return;
    }
    try {
      await signInWithEmail(email.trim(), password);
      onNotify(lang === 'am' ? 'በተሳካ ሁኔታ ገብተዋል!' : 'Signed in successfully!');
      onSuccessRedirectHome();
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Sign-in failed.');
    }
  };

  const handleResetSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    clearAuthError();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setLocalError(lang === 'am' ? 'እባክዎ ትክክለኛ ኢሜል ያስገቡ።' : 'Enter a valid email address.');
      return;
    }
    try {
      await sendPasswordReset(email.trim());
      setResetSent(true);
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Unable to send reset link.');
    }
  };

  const handleGoogleClick = async () => {
    setLocalError(null);
    clearAuthError();
    const ok = await signInWithGoogle();
    if (ok) {
      onNotify(lang === 'am' ? 'በGoogle መለያ በተሳካ ሁኔታ ገብተዋል!' : 'Signed in with Google!');
      onSuccessRedirectHome();
    }
  };

  const displayError = localError || authError;

  const content = (
    <div className="w-full max-w-lg mx-auto rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
      <div className="bg-slate-950 text-white px-6 py-5 flex items-center justify-between gap-4">
        <div>
          <EmaLogo size="sm" className="[&_span]:text-white [&_span_span]:text-emerald-400" />
          <p className="text-xs text-slate-300 mt-1.5">
            {mode === 'register'
              ? lang === 'am'
                ? 'አዲስ የገዢ መለያ ይፍጠሩ — በኢትዮጵያ ብር ይግዙ'
                : 'Create your EMA Buyer Account to order, message sellers, and save favorites.'
              : mode === 'login'
                ? lang === 'am'
                  ? 'ወደ እማ መለያዎ ይግቡ'
                  : 'Sign in to your EMA Buyer, Seller, or Admin account.'
                : lang === 'am'
                  ? 'የይለፍ ቃልዎን ይቀይሩ'
                  : 'Reset your EMA account password via email.'}
          </p>
        </div>
        {isModal && onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="w-9 h-9 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Mode Switcher */}
      <div className="grid grid-cols-2 border-b border-slate-200 bg-slate-50">
        <button
          type="button"
          onClick={() => switchMode('register')}
          className={`py-3 text-xs font-bold transition-colors cursor-pointer ${
            mode === 'register'
              ? 'bg-white text-emerald-700 border-b-2 border-emerald-600'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          {lang === 'am' ? 'አዲስ ገዢ ምዝገባ' : 'Register as Buyer'}
        </button>
        <button
          type="button"
          onClick={() => switchMode('login')}
          className={`py-3 text-xs font-bold transition-colors cursor-pointer ${
            mode === 'login' || mode === 'reset'
              ? 'bg-white text-emerald-700 border-b-2 border-emerald-600'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          {lang === 'am' ? 'ግባ (Login)' : 'Log In'}
        </button>
      </div>

      <div className="p-6">
        <div id={recaptchaContainerId} />

        {displayError && (
          <div className="mb-4 rounded-xl border border-red-200 bg-red-50 p-3 flex items-start gap-2.5 text-xs text-red-800">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
            <span>{displayError}</span>
          </div>
        )}

        {mode === 'register' && (
          <form onSubmit={handleRegisterSubmit} className="space-y-3.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {lang === 'am' ? 'የመጀመሪያ ስም *' : 'First Name *'}
                </label>
                <div className="relative">
                  <UserIcon className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    required
                    value={firstName}
                    onChange={(e) => setFirstName(e.target.value)}
                    placeholder={lang === 'am' ? 'አበበ' : 'Abebe'}
                    className="w-full min-h-[42px] pl-9 pr-3 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:border-emerald-600"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {lang === 'am' ? 'የአባት ስም *' : "Father's Name *"}
                </label>
                <div className="relative">
                  <UserIcon className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    required
                    value={fatherName}
                    onChange={(e) => setFatherName(e.target.value)}
                    placeholder={lang === 'am' ? 'ከበደ' : 'Kebede'}
                    className="w-full min-h-[42px] pl-9 pr-3 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:border-emerald-600"
                  />
                </div>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {lang === 'am' ? 'የኢትዮጵያ ስልክ ቁጥር *' : 'Ethiopian Phone Number *'}
              </label>
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <Phone className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="tel"
                    required
                    value={phone}
                    onChange={(e) => {
                      setPhone(e.target.value);
                      setPhoneVerified(false);
                    }}
                    placeholder="+251 911 234 567"
                    className="w-full min-h-[42px] pl-9 pr-3 rounded-xl border border-slate-200 text-sm text-slate-900 tabular-nums focus:outline-none focus:border-emerald-600"
                  />
                </div>
                <button
                  type="button"
                  onClick={handleSendPhoneOtp}
                  disabled={otpSending || phoneVerified}
                  className="px-3 rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 text-xs font-bold whitespace-nowrap cursor-pointer disabled:opacity-60"
                >
                  {phoneVerified
                    ? lang === 'am'
                      ? 'ተረጋግጧል ✓'
                      : 'Verified ✓'
                    : otpSending
                      ? '...'
                      : lang === 'am'
                        ? 'OTP ላክ'
                        : 'Verify OTP'}
                </button>
              </div>
              {otpInfo && (
                <p className="mt-1.5 text-[11px] text-slate-600 leading-relaxed">{otpInfo}</p>
              )}
              {otpConfirmResult && !phoneVerified && (
                <div className="mt-2 flex gap-2">
                  <input
                    type="text"
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value)}
                    placeholder="Enter 6-digit OTP"
                    className="flex-1 min-h-[38px] px-3 rounded-lg border border-slate-200 text-xs tabular-nums"
                  />
                  <button
                    type="button"
                    onClick={handleVerifyOtp}
                    className="px-3 rounded-lg bg-slate-900 text-white text-xs font-semibold cursor-pointer"
                  >
                    Confirm Code
                  </button>
                </div>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {lang === 'am' ? 'ኢሜል አድራሻ *' : 'Email Address *'}
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="abebe@example.com"
                  className="w-full min-h-[42px] pl-9 pr-3 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:border-emerald-600"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {lang === 'am' ? 'የይለፍ ቃል *' : 'Password *'}
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Min. 6 characters"
                    className="w-full min-h-[42px] pl-9 pr-3 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:border-emerald-600"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {lang === 'am' ? 'የይለፍ ቃል አረጋግጥ *' : 'Confirm Password *'}
                </label>
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter password"
                    className="w-full min-h-[42px] pl-9 pr-3 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:border-emerald-600"
                  />
                </div>
              </div>
            </div>

            <button
              type="submit"
              disabled={signingIn}
              className="w-full min-h-[44px] rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold shadow-sm transition-colors disabled:opacity-60 cursor-pointer"
            >
              {signingIn
                ? lang === 'am'
                  ? 'መለያ በመፍጠር ላይ...'
                  : 'Creating Buyer Account...'
                : lang === 'am'
                  ? 'የገዢ መለያ ፍጠር'
                  : 'Create Buyer Account'}
            </button>
          </form>
        )}

        {mode === 'login' && (
          <form onSubmit={handleLoginSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {lang === 'am' ? 'ኢሜል አድራሻ' : 'Email Address'}
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full min-h-[42px] pl-9 pr-3 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:border-emerald-600"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-semibold text-slate-700">
                  {lang === 'am' ? 'የይለፍ ቃል' : 'Password'}
                </label>
                <button
                  type="button"
                  onClick={() => switchMode('reset')}
                  className="text-xs font-semibold text-emerald-700 hover:underline cursor-pointer"
                >
                  {lang === 'am' ? 'የይለፍ ቃል ረሱ?' : 'Forgot password?'}
                </button>
              </div>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full min-h-[42px] pl-9 pr-3 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:border-emerald-600"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={signingIn}
              className="w-full min-h-[44px] rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold shadow-sm transition-colors disabled:opacity-60 cursor-pointer"
            >
              {signingIn
                ? lang === 'am'
                  ? 'በመግባት ላይ...'
                  : 'Signing in...'
                : lang === 'am'
                  ? 'ግባ'
                  : 'Log In with Email'}
            </button>
          </form>
        )}

        {mode === 'reset' && (
          <form onSubmit={handleResetSubmit} className="space-y-4">
            {resetSent ? (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-xs text-emerald-900 flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                <div>
                  <p className="font-bold">
                    {lang === 'am' ? 'የይለፍ ቃል መቀየሪያ ተልኳል' : 'Password reset email sent'}
                  </p>
                  <p className="mt-1">
                    {lang === 'am'
                      ? `እባክዎ ${email} የኢሜል ሳጥንዎን ይፈትሹ።`
                      : `Check ${email} for your Firebase password reset link.`}
                  </p>
                </div>
              </div>
            ) : (
              <>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {lang === 'am' ? 'የተመዘገበ ኢሜል አድራሻ' : 'Registered Email Address'}
                  </label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full min-h-[42px] px-3.5 rounded-xl border border-slate-200 text-sm"
                  />
                </div>
                <button
                  type="submit"
                  className="w-full min-h-[44px] rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-bold cursor-pointer"
                >
                  {lang === 'am' ? 'የመቀየሪያ ሊንክ ላክ' : 'Send Password Reset Link'}
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() => switchMode('login')}
              className="w-full text-xs font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
            >
              ← {lang === 'am' ? 'ወደ መግቢያ ተመለስ' : 'Back to Log In'}
            </button>
          </form>
        )}

        {/* Divider + Instant Google Sign-In */}
        <div className="my-5 flex items-center gap-3">
          <div className="h-px flex-1 bg-slate-200" />
          <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            {lang === 'am' ? 'ወይም' : 'OR'}
          </span>
          <div className="h-px flex-1 bg-slate-200" />
        </div>

        <button
          type="button"
          onClick={handleGoogleClick}
          disabled={signingIn}
          className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-900 text-sm font-semibold flex items-center justify-center gap-2.5 transition-colors cursor-pointer disabled:opacity-60"
        >
          <ShieldCheck className="w-4 h-4 text-emerald-600" />
          <span>{lang === 'am' ? 'በGoogle መለያ ይቀጥሉ' : 'Continue with Google'}</span>
        </button>
      </div>
    </div>
  );

  if (isModal) {
    return (
      <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
        <div className="my-auto w-full max-w-lg">{content}</div>
      </div>
    );
  }

  return content;
};
