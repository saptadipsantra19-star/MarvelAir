import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { ShieldCheck, Moon, Sun, Eye, ArrowRight, RefreshCw, Lock } from 'lucide-react';
import type { AccessibilitySettings, ActiveSession } from '../types';
import { apiFetch, ApiError } from '../utils/api';
import { loadLocalAccounts, saveLocalAccount } from '../utils/storage';
import { BotanicalLeafMark, LeafBranchCorner, ResilientImage } from './BotanicalAccents';

interface AuthGateProps {
  accessibility: AccessibilitySettings;
  onUpdateAccessibility: (next: AccessibilitySettings) => void;
  onAuthenticated: (session: ActiveSession) => void;
}

interface ChallengeState {
  challengeId: string;
  question: string;
  verificationCode: string;
  expiresInSeconds: number;
}

export function AuthGate({
  accessibility,
  onUpdateAccessibility,
  onAuthenticated,
}: AuthGateProps) {
  const savedAccounts = Object.values(loadLocalAccounts());
  const [step, setStep] = useState<'credentials' | 'verify'>('credentials');
  const [name, setName] = useState(savedAccounts[0]?.name || '');
  const [email, setEmail] = useState(savedAccounts[0]?.email || '');
  const [passphrase, setPassphrase] = useState('');
  const [honeypot, setHoneypot] = useState(''); // Hidden anti-spam trap

  const [challenge, setChallenge] = useState<ChallengeState | null>(null);
  const [challengeAnswer, setChallengeAnswer] = useState('');
  const [verificationCodeInput, setVerificationCodeInput] = useState('');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const existingAccount = email
    ? loadLocalAccounts()[email.trim().toLowerCase()]
    : undefined;

  async function handleRequestChallenge(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError('Please enter a valid email address.');
      return;
    }
    if (!existingAccount && name.trim().length < 2) {
      setError('Please enter your name to set up your local profile.');
      return;
    }
    if (passphrase.length < 8) {
      setError('Please use a passphrase of at least 8 characters.');
      return;
    }

    setLoading(true);
    try {
      const data = await apiFetch<ChallengeState>('/api/auth/challenge', {
        method: 'POST',
        body: {
          email: email.trim().toLowerCase(),
          website: honeypot,
        },
      });
      setChallenge(data);
      setChallengeAnswer('');
      setVerificationCodeInput('');
      setStep('verify');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to start verification. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  async function handleVerifyLogin(e: React.FormEvent) {
    e.preventDefault();
    if (!challenge) return;
    setError(null);
    setLoading(true);

    try {
      const accounts = loadLocalAccounts();
      const stored = accounts[email.trim().toLowerCase()];

      const data = await apiFetch<{
        token: string;
        user: { email: string; name: string; passphraseHash: string };
      }>('/api/auth/verify', {
        method: 'POST',
        body: {
          email: email.trim().toLowerCase(),
          name: (name.trim() || stored?.name || email.split('@')[0]).trim(),
          passphrase,
          storedPassphraseHash: stored?.passphraseHash,
          challengeId: challenge.challengeId,
          challengeAnswer: challengeAnswer.trim(),
          verificationCode: verificationCodeInput.trim(),
          website: honeypot,
        },
      });

      const now = new Date().toISOString();
      saveLocalAccount({
        email: data.user.email,
        name: data.user.name,
        passphraseHash: data.user.passphraseHash,
        createdAt: stored?.createdAt || now,
        lastLoginAt: now,
      });

      onAuthenticated({
        token: data.token,
        email: data.user.email,
        name: data.user.name,
      });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Verification failed. Please double-check your entries.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen botanical-canvas flex flex-col justify-between">
      {/* Compact top accessibility bar */}
      <header className="w-full max-w-6xl mx-auto px-5 sm:px-8 py-5 flex items-center justify-between gap-4">
        <div className="flex items-center gap-2.5 shrink-0">
          <BotanicalLeafMark className="w-7 h-7" />
          <span className="font-display text-xl font-semibold tracking-tight text-[#1A241E] dark:text-[#F1F4EC] whitespace-nowrap">
            Marvel Air
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <motion.button
            whileTap={{ scale: 0.96 }}
            type="button"
            onClick={() =>
              onUpdateAccessibility({
                ...accessibility,
                fontSize:
                  accessibility.fontSize === 'standard'
                    ? 'large'
                    : accessibility.fontSize === 'large'
                      ? 'xlarge'
                      : 'standard',
              })
            }
            className="min-h-[44px] px-3 py-2 rounded-xl border border-[#E4E6DC] dark:border-white/15 bg-white/80 dark:bg-white/10 dark:backdrop-blur-md text-xs font-medium text-[#35463B] dark:text-[#D9E6DE] hover:border-[#23533A] dark:hover:border-[#6DC090] transition-colors flex items-center gap-1.5 whitespace-nowrap"
            aria-label="Cycle text size"
          >
            <Eye className="w-4 h-4" />
            <span>Text: {accessibility.fontSize === 'standard' ? 'Normal' : accessibility.fontSize === 'large' ? 'Large' : 'XL'}</span>
          </motion.button>

          <motion.button
            whileTap={{ scale: 0.96 }}
            type="button"
            onClick={() =>
              onUpdateAccessibility({
                ...accessibility,
                theme: accessibility.theme === 'light' ? 'dark' : 'light',
              })
            }
            className="min-h-[44px] min-w-[44px] px-3 py-2 rounded-xl border border-[#E4E6DC] dark:border-white/15 bg-white/80 dark:bg-white/10 dark:backdrop-blur-md text-[#35463B] dark:text-[#D9E6DE] hover:border-[#23533A] dark:hover:border-[#6DC090] transition-colors flex items-center justify-center gap-1.5 text-xs font-medium whitespace-nowrap"
            aria-label="Toggle dark mode"
          >
            {accessibility.theme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
            <span className="hidden sm:inline">{accessibility.theme === 'light' ? 'Dark' : 'Light'}</span>
          </motion.button>
        </div>
      </header>

      {/* Main split showcase */}
      <main className="flex-1 w-full max-w-6xl mx-auto px-5 sm:px-8 py-4 sm:py-8 flex items-center">
        <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-stretch">
          {/* Left botanical editorial panel */}
          <div className="lg:col-span-6 relative rounded-3xl overflow-hidden organic-card flex flex-col justify-between min-h-[260px] lg:min-h-[540px]">
            <ResilientImage
              src="/src/assets/images/hero_botanical_canopy_1795876817714.jpg"
              alt="Fresh eucalyptus leaves casting dappled sunlight on a warm off-white plaster wall"
              fallbackTitle="Marvel Air"
              className="absolute inset-0 w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#16291E]/85 via-[#16291E]/35 to-[#16291E]/10" />

            <div className="relative z-10 p-6 sm:p-8 flex flex-col justify-end h-full text-[#FAF9F5]">
              <p className="text-xs tracking-wide text-[#D7E9DD] mb-3">
                Urban Air Quality · Weather · Sustainable Living
              </p>
              <h1 className="font-display text-3xl sm:text-4xl font-semibold leading-tight mb-3 text-white">
                Breathe clearly through every corner of your day.
              </h1>
              <p className="text-sm sm:text-base text-[#E5EFE8] max-w-md leading-relaxed">
                Track real-time neighborhood air quality, plan cleaner daily routes, care for indoor spaces, and protect every member of your household—stored privately on your device.
              </p>
            </div>
          </div>

          {/* Right verified login form */}
          <div className="lg:col-span-6 relative organic-card rounded-3xl p-6 sm:p-10 flex flex-col justify-center overflow-hidden">
            <LeafBranchCorner className="absolute -top-2 -right-3 w-44 h-28 opacity-80" />

            <div className="relative z-10">
              <div className="flex items-center gap-2 text-xs text-[#4D5E53] dark:text-[#A6B8AC] mb-2">
                <ShieldCheck className="w-4 h-4 text-[#23533A] dark:text-[#68B388]" />
                <span>Verified Access</span>
                <span aria-hidden="true">·</span>
                <span>Private Local Workspace</span>
              </div>

              <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[#1A241E] dark:text-[#F1F4EC] mb-2">
                {step === 'credentials'
                  ? existingAccount
                    ? 'Welcome back'
                    : 'Verify & enter Marvel Air'
                  : 'Complete quick verification'}
              </h2>

              <p className="text-sm text-[#4D5E53] dark:text-[#A6B8AC] mb-6">
                {step === 'credentials'
                  ? 'Sign in with your passphrase and complete a quick human check before opening your workspace.'
                  : 'Answer the quick human check and confirm your 6-digit verification code to unlock your session.'}
              </p>

              {/* Returning local profiles quick select */}
              {step === 'credentials' && savedAccounts.length > 0 && (
                <div className="mb-5">
                  <p className="text-xs font-medium text-[#4D5E53] dark:text-[#A6B8AC] mb-2">
                    Saved profiles on this device
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {savedAccounts.map((acc) => (
                      <button
                        key={acc.email}
                        type="button"
                        onClick={() => {
                          setEmail(acc.email);
                          setName(acc.name);
                          setError(null);
                        }}
                        className={`min-h-[40px] px-3.5 py-1.5 rounded-xl text-xs font-medium border transition-colors whitespace-nowrap ${
                          email.toLowerCase() === acc.email.toLowerCase()
                            ? 'bg-[#23533A] text-white border-[#23533A] dark:bg-[#68B388] dark:text-[#111814] dark:border-[#68B388]'
                            : 'bg-[#F2F1EA] dark:bg-[#202D26] text-[#2A3B31] dark:text-[#DDE7E0] border-[#E4E6DC] dark:border-[#2B3B32]'
                        }`}
                      >
                        {acc.name} · {acc.email}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {error && (
                <div
                  role="alert"
                  className="mb-5 rounded-xl border border-[#E8B4B8] dark:border-[#6E2A31] bg-[#FCF0F1] dark:bg-[#32171A] px-4 py-3 text-sm text-[#8F1F28] dark:text-[#F49AA1]"
                >
                  {error}
                </div>
              )}

              <AnimatePresence mode="wait">
                {step === 'credentials' ? (
                  <motion.form
                    key="step-credentials"
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -8 }}
                    transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                    onSubmit={handleRequestChallenge}
                    className="space-y-4"
                  >
                  {/* Honeypot field hidden from human users */}
                  <div className="hidden" aria-hidden="true">
                    <label htmlFor="website-field">Website</label>
                    <input
                      id="website-field"
                      type="text"
                      tabIndex={-1}
                      autoComplete="off"
                      value={honeypot}
                      onChange={(e) => setHoneypot(e.target.value)}
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="auth-name"
                      className="block text-sm font-medium text-[#2A3B31] dark:text-[#D5E1D9] mb-1.5"
                    >
                      Your Name
                    </label>
                    <input
                      id="auth-name"
                      type="text"
                      required={!existingAccount}
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="e.g., Maya Patel"
                      className="w-full min-h-[46px] px-4 py-2.5 rounded-xl bg-[#FAF9F5] dark:bg-[#111814] border border-[#DCE0D3] dark:border-[#2F4137] text-[#1A241E] dark:text-[#F1F4EC] placeholder:text-[#86968B] focus:outline-none focus:ring-2 focus:ring-[#23533A] dark:focus:ring-[#68B388]"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="auth-email"
                      className="block text-sm font-medium text-[#2A3B31] dark:text-[#D5E1D9] mb-1.5"
                    >
                      Email Address
                    </label>
                    <input
                      id="auth-email"
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="w-full min-h-[46px] px-4 py-2.5 rounded-xl bg-[#FAF9F5] dark:bg-[#111814] border border-[#DCE0D3] dark:border-[#2F4137] text-[#1A241E] dark:text-[#F1F4EC] placeholder:text-[#86968B] focus:outline-none focus:ring-2 focus:ring-[#23533A] dark:focus:ring-[#68B388]"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="auth-passphrase"
                      className="block text-sm font-medium text-[#2A3B31] dark:text-[#D5E1D9] mb-1.5"
                    >
                      {existingAccount ? 'Passphrase' : 'Create Passphrase (8+ characters)'}
                    </label>
                    <div className="relative">
                      <input
                        id="auth-passphrase"
                        type="password"
                        required
                        minLength={8}
                        value={passphrase}
                        onChange={(e) => setPassphrase(e.target.value)}
                        placeholder="Enter at least 8 characters"
                        className="w-full min-h-[46px] pl-4 pr-10 py-2.5 rounded-xl bg-[#FAF9F5] dark:bg-[#111814] border border-[#DCE0D3] dark:border-[#2F4137] text-[#1A241E] dark:text-[#F1F4EC] placeholder:text-[#86968B] focus:outline-none focus:ring-2 focus:ring-[#23533A] dark:focus:ring-[#68B388]"
                      />
                      <Lock className="w-4 h-4 text-[#74857A] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-[#23533A] hover:bg-[#1C442F] dark:bg-[#68B388] dark:hover:bg-[#7BC198] text-white dark:text-[#111814] font-semibold text-sm transition-colors flex items-center justify-center gap-2 disabled:opacity-60"
                  >
                    <span>{loading ? 'Preparing verification...' : 'Continue to Verification'}</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </motion.form>
              ) : (
                <motion.form
                  key="step-verify"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                  onSubmit={handleVerifyLogin}
                  className="space-y-4"
                >
                  {/* Verification code delivery box */}
                  <div className="rounded-2xl bg-[#F2F1EA] dark:bg-[#202D26] border border-[#DFE3D5] dark:border-[#2D3E34] p-4">
                    <p className="text-xs font-medium text-[#4D5E53] dark:text-[#A6B8AC] mb-1">
                      One-Time Verification Code for {email}
                    </p>
                    <div className="flex items-center justify-between gap-3">
                      <span className="font-mono text-2xl font-semibold tracking-[0.22em] text-[#23533A] dark:text-[#7AC69B] tabular-nums">
                        {challenge?.verificationCode}
                      </span>
                      <button
                        type="button"
                        onClick={() => setVerificationCodeInput(challenge?.verificationCode || '')}
                        className="min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-medium bg-white dark:bg-[#18221D] border border-[#D7DDD0] dark:border-[#32463B] text-[#23533A] dark:text-[#84CAA1] hover:bg-[#FAF9F5] transition-colors whitespace-nowrap"
                      >
                        Fill Code
                      </button>
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="verify-code"
                      className="block text-sm font-medium text-[#2A3B31] dark:text-[#D5E1D9] mb-1.5"
                    >
                      Enter 6-Digit Verification Code
                    </label>
                    <input
                      id="verify-code"
                      type="text"
                      inputMode="numeric"
                      required
                      maxLength={6}
                      value={verificationCodeInput}
                      onChange={(e) => setVerificationCodeInput(e.target.value.replace(/\D/g, ''))}
                      placeholder="6-digit code"
                      className="w-full min-h-[46px] px-4 py-2.5 rounded-xl bg-[#FAF9F5] dark:bg-[#111814] border border-[#DCE0D3] dark:border-[#2F4137] font-mono text-base tracking-widest text-[#1A241E] dark:text-[#F1F4EC] focus:outline-none focus:ring-2 focus:ring-[#23533A] dark:focus:ring-[#68B388]"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="human-check"
                      className="block text-sm font-medium text-[#2A3B31] dark:text-[#D5E1D9] mb-1.5"
                    >
                      {challenge?.question}
                    </label>
                    <input
                      id="human-check"
                      type="text"
                      inputMode="numeric"
                      required
                      maxLength={4}
                      value={challengeAnswer}
                      onChange={(e) => setChallengeAnswer(e.target.value.replace(/\D/g, ''))}
                      placeholder="Enter the sum"
                      className="w-full min-h-[46px] px-4 py-2.5 rounded-xl bg-[#FAF9F5] dark:bg-[#111814] border border-[#DCE0D3] dark:border-[#2F4137] font-mono text-base text-[#1A241E] dark:text-[#F1F4EC] focus:outline-none focus:ring-2 focus:ring-[#23533A] dark:focus:ring-[#68B388]"
                    />
                  </div>

                  <div className="flex items-center gap-3 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        setStep('credentials');
                        setError(null);
                      }}
                      className="min-h-[48px] px-4 py-3 rounded-xl border border-[#DCE0D3] dark:border-[#2F4137] text-sm font-medium text-[#3B4C41] dark:text-[#C8D6CD] hover:bg-[#F2F1EA] dark:hover:bg-[#202D26] transition-colors whitespace-nowrap"
                    >
                      Back
                    </button>
                    <button
                      type="submit"
                      disabled={loading}
                      className="flex-1 min-h-[48px] px-5 py-3 rounded-xl bg-[#23533A] hover:bg-[#1C442F] dark:bg-[#68B388] dark:hover:bg-[#7BC198] text-white dark:text-[#111814] font-semibold text-sm transition-colors flex items-center justify-center gap-2 disabled:opacity-60"
                    >
                      {loading ? (
                        <>
                          <RefreshCw className="w-4 h-4 animate-spin" />
                          <span>Verifying...</span>
                        </>
                      ) : (
                        <>
                          <span>Verify & Sign In</span>
                          <ArrowRight className="w-4 h-4" />
                        </>
                      )}
                    </button>
                  </div>
                </motion.form>
              )}
              </AnimatePresence>

              <p className="mt-6 text-xs text-[#617367] dark:text-[#8CA093] leading-relaxed">
                Your routines, family profiles, and preferences stay saved exclusively in your browser’s local storage.
              </p>
            </div>
          </div>
        </div>
      </main>

      <footer className="w-full max-w-6xl mx-auto px-5 sm:px-8 py-4 text-xs text-[#617367] dark:text-[#8CA093] flex flex-wrap items-center justify-between gap-2">
        <span>Marvel Air · Urban Environmental Companion</span>
        <span>Designed for desktop & mobile accessibility</span>
      </footer>
    </div>
  );
}
