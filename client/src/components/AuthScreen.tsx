import {
  ArrowRight,
  Buildings,
  CheckCircle,
  Compass,
  Key,
  LockKey,
  NewspaperClipping,
  ShieldCheck,
  Sparkle,
} from '@phosphor-icons/react';
import { motion } from 'framer-motion';
import React, { useState } from 'react';
import { api } from '../lib/api.js';
import { APP_BRAND_NAME, APP_TAGLINE } from '../lib/utils.js';

interface AuthScreenProps {
  onSuccess: () => void;
}

export function AuthScreen({ onSuccess }: AuthScreenProps) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  // Production-ready empty initial inputs (with 1-click Demo Fill helper in local dev)
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [organizationName, setOrganizationName] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fillDemoAccount = () => {
    setEmail('founder@acme.io');
    setPassword('SuperSafePassword2026');
    setFullName('Alex Mercer');
    setOrganizationName('Acme Corp Intelligence');
    setError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    try {
      if (mode === 'login') {
        await api.login({ email, password });
      } else {
        await api.register({
          email,
          password,
          fullName,
          organizationName: organizationName || undefined,
        });
      }
      onSuccess();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-palette-creamSoft">
      {/* Left Bespoke Editorial Panel (#244855 Deep Petrol Navy + Custom Architectural SVG Illustration) */}
      <div className="lg:w-7/12 bg-palette-navy text-palette-cream p-8 lg:p-14 flex flex-col justify-between relative overflow-hidden">
        {/* Custom Animated Geometric Graphic SVG */}
        <svg
          className="absolute right-0 top-0 w-[560px] h-[560px] opacity-25 pointer-events-none"
          viewBox="0 0 500 500"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          <circle
            cx="380"
            cy="120"
            r="220"
            stroke="#90AEAD"
            strokeWidth="1.5"
            strokeDasharray="6 6"
          />
          <circle cx="380" cy="120" r="150" stroke="#FBE9D0" strokeWidth="1" />
          <circle cx="380" cy="120" r="85" fill="#E64833" fillOpacity="0.28" />
          <path
            d="M160 360 C 240 220, 340 280, 460 110"
            stroke="#E64833"
            strokeWidth="3"
            strokeLinecap="round"
          />
          <rect
            x="230"
            y="240"
            width="110"
            height="110"
            rx="16"
            stroke="#874F41"
            strokeWidth="2"
            fill="#874F41"
            fillOpacity="0.2"
          />
        </svg>

        {/* Top Brand Emblem */}
        <motion.div
          initial={{ opacity: 0, y: -12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
          className="relative z-10 flex items-center gap-3.5"
        >
          <div className="w-11 h-11 rounded-2xl bg-palette-coral text-palette-cream flex items-center justify-center shadow-lg">
            <Compass weight="duotone" className="w-6 h-6" />
          </div>
          <div>
            <span className="font-serif text-xl font-semibold tracking-tight text-palette-cream block">
              {APP_BRAND_NAME}
            </span>
            <span className="text-xs text-palette-sage tracking-wide uppercase font-medium">
              {APP_TAGLINE}
            </span>
          </div>
        </motion.div>

        {/* Center Editorial Copy & Visual Preview Card */}
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.1 }}
          className="relative z-10 my-10 max-w-xl space-y-6"
        >
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-palette-umber/40 border border-palette-umberLight/50 text-palette-cream text-xs font-medium">
            <NewspaperClipping weight="duotone" className="w-4 h-4 text-palette-coral" />
            <span>Crafted for Founders, Principals & Decision Makers</span>
          </div>

          <h1 className="font-serif text-3xl sm:text-5xl font-semibold tracking-tight leading-[1.15] text-palette-cream">
            Your company’s scattered notes & numbers, distilled into a calm morning read.
          </h1>

          <p className="text-sm sm:text-base text-palette-sageLight/90 leading-relaxed">
            Drop in raw meeting transcripts, PDF reports, and revenue spreadsheets.
            Vespera weaves them into a daily executive dispatch—complete with verified
            figures and one-click source proof.
          </p>

          {/* Architectural Capabilities Showcase Card (Industry-neutral for any B2B client) */}
          <div className="p-5 rounded-2xl bg-palette-navyDark/75 border border-palette-sage/25 backdrop-blur-xs space-y-3">
            <div className="flex items-center justify-between text-xs">
              <span className="font-serif italic text-palette-cream">
                Executive Intelligence Architecture
              </span>
              <span className="px-2.5 py-0.5 rounded-full bg-palette-coral/20 text-palette-coral border border-palette-coral/40 font-medium">
                Multi-Source Synthesis
              </span>
            </div>
            <div className="grid grid-cols-3 gap-3 pt-1">
              <div className="p-3 rounded-xl bg-palette-navy/90 border border-palette-sage/20">
                <span className="text-[11px] text-palette-sage block">
                  Morning Dispatch
                </span>
                <span className="font-serif text-sm sm:text-base font-semibold text-palette-cream">
                  Wins & Watchlist
                </span>
              </div>
              <div className="p-3 rounded-xl bg-palette-navy/90 border border-palette-sage/20">
                <span className="text-[11px] text-palette-sage block">
                  Financial Ledger
                </span>
                <span className="font-serif text-sm sm:text-base font-semibold text-palette-coral">
                  Exact SQL Math
                </span>
              </div>
              <div className="p-3 rounded-xl bg-palette-navy/90 border border-palette-sage/20">
                <span className="text-[11px] text-palette-sage block">
                  Source Provenance
                </span>
                <span className="font-serif text-sm sm:text-base font-semibold text-palette-cream">
                  100% Footnoted
                </span>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
            {[
              'Daily Wins, Watchlist & Next Steps',
              'Instant Q&A across notes & spreadsheets',
              'Click any claim to read the exact source',
              'Private company vault isolation',
            ].map((item) => (
              <div
                key={item}
                className="flex items-center gap-2 text-xs text-palette-cream/90"
              >
                <CheckCircle
                  weight="duotone"
                  className="w-4 h-4 text-palette-coral shrink-0"
                />
                <span>{item}</span>
              </div>
            ))}
          </div>
        </motion.div>

        <div className="relative z-10 flex items-center gap-2 text-xs text-palette-sage">
          <ShieldCheck weight="duotone" className="w-4 h-4 text-palette-coral" />
          <span>End-to-End Encrypted Session • Zero Cross-Company Data Sharing</span>
        </div>
      </div>

      {/* Right Warm Cream Sign-In Card (#FBE9D0 & #FDF6EC) */}
      <div className="lg:w-5/12 flex items-center justify-center p-6 sm:p-12">
        <motion.div
          initial={{ opacity: 0, scale: 0.97 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.45 }}
          className="w-full max-w-md bg-white border-2 border-palette-creamWarm rounded-3xl shadow-editorial p-8"
        >
          <div className="mb-6">
            <div className="flex items-center justify-between gap-2 mb-3">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-palette-umber bg-palette-cream px-3 py-1 rounded-full border border-palette-umber/20">
                <Buildings weight="duotone" className="w-4 h-4 text-palette-coral" />
                {mode === 'login' ? 'Executive Desk' : 'New Workspace Edition'}
              </span>
              {import.meta.env.DEV && (
                <button
                  type="button"
                  onClick={fillDemoAccount}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-palette-navy bg-palette-sage/25 hover:bg-palette-sage/40 px-2.5 py-1 rounded-full border border-palette-sage transition-colors cursor-pointer"
                  title="Quick-fill demo account credentials for local testing"
                >
                  <Key weight="duotone" className="w-3.5 h-3.5 text-palette-coral" />
                  <span>Quick Fill Demo</span>
                </button>
              )}
            </div>
            <h2 className="font-serif text-2xl sm:text-3xl font-semibold text-palette-navy">
              {mode === 'login' ? 'Open Today’s Dispatch' : 'Establish Your Desk'}
            </h2>
            <p className="text-sm text-palette-umber mt-1">
              {mode === 'login'
                ? 'Sign in to review your morning briefing and company library.'
                : 'Set up your private company briefing studio in seconds.'}
            </p>
          </div>

          {error && (
            <div className="mb-5 p-3.5 bg-palette-coral/10 border border-palette-coral/30 rounded-2xl text-xs text-palette-coral font-semibold">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'register' && (
              <>
                <div>
                  <label className="block text-xs font-semibold text-palette-navy mb-1.5">
                    Your Full Name
                  </label>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className="w-full px-4 py-2.5 text-sm bg-palette-creamSoft border border-palette-sage/50 rounded-xl focus:outline-none focus:border-palette-navy focus:bg-white transition-all"
                    placeholder="Alex Mercer"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-palette-navy mb-1.5">
                    Company or Studio Name
                  </label>
                  <input
                    type="text"
                    value={organizationName}
                    onChange={(e) => setOrganizationName(e.target.value)}
                    className="w-full px-4 py-2.5 text-sm bg-palette-creamSoft border border-palette-sage/50 rounded-xl focus:outline-none focus:border-palette-navy focus:bg-white transition-all"
                    placeholder="Acme Corp"
                  />
                </div>
              </>
            )}

            <div>
              <label className="block text-xs font-semibold text-palette-navy mb-1.5">
                Work Email
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-4 py-2.5 text-sm bg-palette-creamSoft border border-palette-sage/50 rounded-xl focus:outline-none focus:border-palette-navy focus:bg-white transition-all"
                placeholder="founder@acme.io"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-palette-navy mb-1.5">
                Password
              </label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full px-4 py-2.5 text-sm bg-palette-creamSoft border border-palette-sage/50 rounded-xl focus:outline-none focus:border-palette-navy focus:bg-white transition-all"
              />
              {mode === 'register' && (
                <p className="text-[11px] text-palette-umber mt-1.5">
                  At least 10 characters with an uppercase letter, lowercase letter, and
                  number.
                </p>
              )}
            </div>

            <motion.button
              whileHover={{ scale: 1.01 }}
              whileTap={{ scale: 0.99 }}
              type="submit"
              disabled={loading}
              className="w-full py-3.5 px-5 bg-palette-coral hover:bg-palette-coralHover text-white text-sm font-semibold rounded-xl shadow-md disabled:opacity-50 transition-all flex items-center justify-center gap-2 cursor-pointer"
            >
              <LockKey weight="duotone" className="w-4 h-4" />
              {loading
                ? 'Opening Desk...'
                : mode === 'login'
                  ? 'Enter Briefing Studio'
                  : 'Create Company Studio'}
              <ArrowRight weight="bold" className="w-4 h-4" />
            </motion.button>
          </form>

          <div className="mt-6 pt-5 border-t border-palette-cream flex items-center justify-between text-xs text-palette-umber">
            <span>
              {mode === 'login' ? 'First time here?' : 'Already have a workspace?'}
            </span>
            <button
              type="button"
              onClick={() => {
                setError(null);
                setMode(mode === 'login' ? 'register' : 'login');
              }}
              className="font-semibold text-palette-coral hover:underline inline-flex items-center gap-1"
            >
              <Sparkle weight="duotone" className="w-3.5 h-3.5" />
              {mode === 'login' ? 'Establish a new workspace' : 'Return to sign in'}
            </button>
          </div>
        </motion.div>
      </div>
    </div>
  );
}
