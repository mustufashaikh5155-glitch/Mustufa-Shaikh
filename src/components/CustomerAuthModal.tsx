import { useEffect, useState, type FormEvent } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  LogOut,
  Mail,
  ShieldCheck,
  UserCheck,
  X,
} from 'lucide-react';
import { signInWithGoogle } from '../lib/firebase';
import {
  getOtpProvidersStatus,
  sendEmailOtp,
  verifyEmailOtp,
} from '../lib/restaurantService';
import { FIELD_LIMITS } from '../lib/validation';
import type { CustomerAccount, OtpProvidersStatus } from '../types/restaurant';

interface CustomerAuthModalProps {
  open: boolean;
  brandName: string;
  customer: CustomerAccount | null;
  onClose: () => void;
  onCustomerAuthenticated: (customer: CustomerAccount) => void;
  onSignOut: () => Promise<void>;
}

export function CustomerAuthModal({
  open,
  brandName,
  customer,
  onClose,
  onCustomerAuthenticated,
  onSignOut,
}: CustomerAuthModalProps) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [step, setStep] = useState<'form' | 'otp'>('form');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [challengeId, setChallengeId] = useState('');
  const [maskedEmail, setMaskedEmail] = useState('');
  const [cooldownSec, setCooldownSec] = useState(0);
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState('');
  const [providers, setProviders] = useState<OtpProvidersStatus | null>(null);

  useEffect(() => {
    if (!open) return;
    void getOtpProvidersStatus().then(setProviders);
  }, [open]);

  useEffect(() => {
    if (cooldownSec <= 0) return;
    const timer = window.setInterval(() => {
      setCooldownSec((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldownSec]);

  if (!open) return null;

  const resetEmailFlow = () => {
    setStep('form');
    setOtp('');
    setChallengeId('');
    setError('');
  };

  const handleGoogleContinue = async () => {
    setError('');
    setGoogleLoading(true);
    try {
      const cred = await signInWithGoogle();
      const user = cred.user;
      onCustomerAuthenticated({
        id: user.uid,
        name: user.displayName || user.email?.split('@')[0] || 'Customer',
        email: user.email || '',
        authMethod: 'google',
        emailVerified: Boolean(user.emailVerified),
        createdAtMs: Date.now(),
      });
      onClose();
    } catch {
      setError('Google sign-in popup was closed or blocked. Please allow popups and try again.');
    } finally {
      setGoogleLoading(false);
    }
  };

  const handleSendEmailOtp = async (e?: FormEvent) => {
    if (e) e.preventDefault();
    setError('');

    if (mode === 'register' && name.trim().length < 2) {
      setError('Please enter your full name (at least 2 characters).');
      return;
    }
    if (!email.trim() || !email.includes('@')) {
      setError('Please enter a valid email address.');
      return;
    }

    setLoading(true);
    try {
      const res = await sendEmailOtp({
        mode,
        name: mode === 'register' ? name.trim() : undefined,
        email: email.trim(),
      });
      setChallengeId(res.challengeId);
      setMaskedEmail(res.maskedTarget);
      setCooldownSec(res.resendCooldownSeconds);
      setStep('otp');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send email code.');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyEmailOtp = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    const cleanOtp = otp.replace(/\s+/g, '');
    if (!/^\d{6}$/.test(cleanOtp)) {
      setError('Enter the 6-digit verification code sent to your email.');
      return;
    }

    setLoading(true);
    try {
      const verifiedCustomer = await verifyEmailOtp({
        challengeId,
        email: email.trim(),
        otp: cleanOtp,
      });
      onCustomerAuthenticated(verifiedCustomer);
      resetEmailFlow();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid verification code.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="customer-auth-heading"
    >
      <div
        className="fixed inset-0 bg-zinc-950/80 backdrop-blur-sm"
        onClick={onClose}
      />

      <motion.div
        initial={{ opacity: 0, scale: 0.98, y: 8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
        className="relative z-10 w-full max-w-md bg-white text-zinc-950 rounded-2xl border border-zinc-200 shadow-2xl overflow-hidden my-auto"
      >
        <div className="bg-zinc-950 text-white px-6 py-5 border-b border-zinc-800 flex items-start justify-between gap-4">
          <div>
            <p className="text-xs uppercase tracking-[0.2em] text-red-500 font-semibold font-sans">
              Passwordless Access
            </p>
            <h2
              id="customer-auth-heading"
              className="font-display text-2xl font-semibold text-white mt-0.5"
            >
              {customer ? 'Customer Account' : `Sign In to ${brandName}`}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close account modal"
            className="w-10 h-10 inline-flex items-center justify-center rounded-lg border border-zinc-800 text-zinc-300 hover:text-white hover:border-zinc-600 transition-colors shrink-0"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          {customer ? (
            <div className="space-y-5">
              <div className="p-4 bg-zinc-50 border border-zinc-200 rounded-xl space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-full bg-red-600 text-white flex items-center justify-center font-semibold text-sm shrink-0">
                      {customer.name.slice(0, 1).toUpperCase()}
                    </div>
                    <div>
                      <p className="text-base font-semibold text-zinc-950">
                        {customer.name}
                      </p>
                      <p className="text-xs text-zinc-600">{customer.email}</p>
                    </div>
                  </div>
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-red-700 bg-red-50 border border-red-200 px-2.5 py-1 rounded">
                    <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                    Verified
                  </span>
                </div>

                <div className="pt-3 border-t border-zinc-200 text-xs text-zinc-600 space-y-1.5">
                  <div className="flex justify-between">
                    <span>Sign-In Method:</span>
                    <span className="font-semibold text-zinc-950">
                      {customer.authMethod === 'google'
                        ? 'Google Account'
                        : 'One-Time Email Code'}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span>Account ID:</span>
                    <span className="font-mono text-[11px] text-zinc-800">
                      {customer.id.slice(0, 18)}
                    </span>
                  </div>
                  {customer.phone && (
                    <div className="flex justify-between">
                      <span>Verified Mobile:</span>
                      <span className="font-mono tabular-nums font-semibold text-zinc-950">
                        {customer.phone}
                      </span>
                    </div>
                  )}
                </div>
              </div>

              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={onClose}
                  className="flex-1 py-3 px-4 bg-zinc-950 hover:bg-zinc-800 text-white text-sm font-semibold rounded-lg transition-colors min-h-[44px]"
                >
                  Continue Ordering
                </button>
                <button
                  type="button"
                  onClick={() => {
                    void onSignOut().then(onClose);
                  }}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-3 border border-zinc-300 hover:border-red-600 hover:text-red-700 text-sm font-semibold rounded-lg transition-colors min-h-[44px]"
                >
                  <LogOut className="w-4 h-4" aria-hidden="true" />
                  <span>Sign Out</span>
                </button>
              </div>
            </div>
          ) : (
            <AnimatePresence mode="wait">
              <motion.div
                key={`${mode}-${step}`}
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.16 }}
                className="space-y-5"
              >
                {error && (
                  <div
                    role="alert"
                    className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800 flex items-start gap-2.5"
                  >
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                    <span>{error}</span>
                  </div>
                )}

                {/* Option 1: Continue with Google */}
                <button
                  type="button"
                  onClick={() => void handleGoogleContinue()}
                  disabled={googleLoading}
                  className="w-full py-3 px-4 bg-white hover:bg-zinc-50 border border-zinc-300 hover:border-zinc-950 text-zinc-950 text-sm font-semibold rounded-lg transition-colors flex items-center justify-center gap-2.5 min-h-[44px]"
                >
                  <UserCheck className="w-4 h-4 text-red-600" aria-hidden="true" />
                  <span>
                    {googleLoading ? 'Connecting Google...' : 'Continue with Google'}
                  </span>
                </button>

                <div className="relative flex items-center py-1">
                  <div className="flex-grow border-t border-zinc-200" />
                  <span className="shrink mx-3 text-[11px] uppercase tracking-wider text-zinc-400 font-semibold">
                    Or Continue with Email
                  </span>
                  <div className="flex-grow border-t border-zinc-200" />
                </div>

                {/* Mode Switch: Sign In vs Create Passwordless Account */}
                <div
                  role="tablist"
                  aria-label="Email authentication mode"
                  className="grid grid-cols-2 p-1 bg-zinc-100 rounded-lg border border-zinc-200"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={mode === 'login'}
                    onClick={() => {
                      setMode('login');
                      resetEmailFlow();
                    }}
                    className={`py-2 text-xs font-semibold rounded-md transition-colors ${
                      mode === 'login'
                        ? 'bg-zinc-950 text-white'
                        : 'text-zinc-600 hover:text-zinc-950'
                    }`}
                  >
                    Email Sign In
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={mode === 'register'}
                    onClick={() => {
                      setMode('register');
                      resetEmailFlow();
                    }}
                    className={`py-2 text-xs font-semibold rounded-md transition-colors ${
                      mode === 'register'
                        ? 'bg-red-600 text-white'
                        : 'text-zinc-600 hover:text-zinc-950'
                    }`}
                  >
                    Create Account
                  </button>
                </div>

                {providers && !providers.emailOtpAvailable && (
                  <p className="text-xs text-zinc-600 bg-zinc-50 border border-zinc-200 rounded-lg p-3 leading-relaxed">
                    Email OTP delivery requires an email provider key
                    (<span className="font-mono">RESEND_API_KEY</span>,{' '}
                    <span className="font-mono">BREVO_API_KEY</span>, or{' '}
                    <span className="font-mono">SENDGRID_API_KEY</span>). You can sign in
                    immediately using <strong>Continue with Google</strong> above.
                  </p>
                )}

                {step === 'form' ? (
                  <form onSubmit={handleSendEmailOtp} className="space-y-4">
                    {mode === 'register' && (
                      <div>
                        <label
                          htmlFor="cust-auth-name"
                          className="block text-xs font-semibold uppercase tracking-wider text-zinc-600 mb-1.5"
                        >
                          Your Full Name *
                        </label>
                        <input
                          id="cust-auth-name"
                          type="text"
                          required
                          autoComplete="name"
                          maxLength={FIELD_LIMITS.customerName.max}
                          value={name}
                          onChange={(e) => setName(e.target.value)}
                          placeholder="e.g. Ayesha Khan"
                          className="w-full px-3.5 py-2.5 text-sm border border-zinc-300 rounded-lg focus:outline-none focus:border-zinc-950"
                        />
                      </div>
                    )}

                    <div>
                      <label
                        htmlFor="cust-auth-email"
                        className="block text-xs font-semibold uppercase tracking-wider text-zinc-600 mb-1.5"
                      >
                        Email Address *
                      </label>
                      <div className="relative">
                        <Mail
                          className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                          aria-hidden="true"
                        />
                        <input
                          id="cust-auth-email"
                          type="email"
                          required
                          autoComplete="email"
                          maxLength={FIELD_LIMITS.email.max}
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder="you@example.com"
                          className="w-full pl-10 pr-3.5 py-2.5 text-sm border border-zinc-300 rounded-lg focus:outline-none focus:border-zinc-950"
                        />
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={loading}
                      className="w-full py-3 px-4 bg-red-600 hover:bg-red-700 disabled:bg-zinc-400 text-white text-sm font-semibold rounded-lg transition-colors min-h-[44px]"
                    >
                      {loading
                        ? 'Sending Code...'
                        : mode === 'register'
                          ? 'Send Verification Code'
                          : 'Send One-Time Login Code'}
                    </button>

                    <p className="text-[11px] text-zinc-500 text-center">
                      No passwords required. We verify your email with a single-use
                      6-digit verification code.
                    </p>
                  </form>
                ) : (
                  <form onSubmit={handleVerifyEmailOtp} className="space-y-4">
                    <div className="p-3.5 bg-zinc-50 border border-zinc-200 rounded-lg text-xs text-zinc-700 space-y-1">
                      <p>
                        Enter the 6-digit verification code sent to{' '}
                        <strong className="text-zinc-950">{maskedEmail || email}</strong>.
                      </p>
                      <button
                        type="button"
                        onClick={resetEmailFlow}
                        className="inline-flex items-center gap-1 text-red-700 font-semibold hover:text-red-800 pt-1"
                      >
                        <ArrowLeft className="w-3 h-3" aria-hidden="true" />
                        <span>Use a different email</span>
                      </button>
                    </div>

                    <div>
                      <label
                        htmlFor="cust-email-otp"
                        className="block text-xs font-semibold uppercase tracking-wider text-zinc-600 mb-1.5"
                      >
                        6-Digit Email Code *
                      </label>
                      <input
                        id="cust-email-otp"
                        type="text"
                        inputMode="numeric"
                        autoComplete="one-time-code"
                        maxLength={6}
                        required
                        value={otp}
                        onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                        placeholder="000000"
                        className="w-full px-4 py-3 text-center font-mono text-xl tracking-[0.35em] border border-zinc-300 rounded-lg focus:outline-none focus:border-zinc-950"
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={loading || otp.length !== 6}
                      className="w-full py-3 px-4 bg-red-600 hover:bg-red-700 disabled:bg-zinc-300 text-white text-sm font-semibold rounded-lg transition-colors min-h-[44px] inline-flex items-center justify-center gap-2"
                    >
                      <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                      <span>
                        {loading
                          ? 'Verifying...'
                          : mode === 'register'
                            ? 'Verify & Create Account'
                            : 'Verify & Sign In'}
                      </span>
                    </button>

                    <div className="text-center">
                      <button
                        type="button"
                        disabled={cooldownSec > 0 || loading}
                        onClick={() => void handleSendEmailOtp()}
                        className="text-xs font-semibold text-zinc-700 hover:text-red-700 disabled:text-zinc-400"
                      >
                        {cooldownSec > 0
                          ? `Resend available in ${cooldownSec}s`
                          : 'Resend verification code'}
                      </button>
                    </div>
                  </form>
                )}
              </motion.div>
            </AnimatePresence>
          )}
        </div>
      </motion.div>
    </div>
  );
}
