import { type FormEvent, useState } from 'react';
import { Eye, EyeOff, Lock, Moon, Sun } from 'lucide-react';
import type { AuthSession, AuthStatus } from '../../shared/types';
import { api, ApiError } from '../lib/api';
import { BrandMark } from './BrandMark';

interface LoginViewProps {
  authStatus: AuthStatus;
  darkMode: boolean;
  onToggleDarkMode: () => void;
  onAuthenticated: (session: AuthSession, updatedStatus?: AuthStatus) => void;
}

export function LoginView({
  authStatus,
  darkMode,
  onToggleDarkMode,
  onAuthenticated,
}: LoginViewProps) {
  const isSetup = authStatus.requiresSetup;
  const [email, setEmail] = useState(authStatus.defaultEmailHint || '');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [streamrunApiKey, setStreamrunApiKey] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      setError('Enter both your email address and password.');
      return;
    }

    if (isSetup) {
      if (password.length < 8) {
        setError('Admin password must be at least 8 characters long.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Passwords do not match.');
        return;
      }
    }

    setSubmitting(true);
    try {
      if (isSetup) {
        const res = await api.setupAdmin({
          email: trimmedEmail,
          password,
          streamrunApiKey: streamrunApiKey.trim() || undefined,
        });
        onAuthenticated(
          { token: res.token, email: res.email, expiresAt: res.expiresAt },
          res.status
        );
      } else {
        const session = await api.login({ email: trimmedEmail, password });
        onAuthenticated(session);
      }
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError('Unable to sign in. Please try again.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F6F8F7] dark:bg-[#0B0F0D] flex flex-col">
      <header className="flex items-center justify-between gap-8 px-6 lg:px-10 h-16 border-b border-neutral-200 dark:border-[#1E2924] bg-white dark:bg-[#0F1512]">
        <a href="#top" className="text-base font-display font-semibold tracking-tight text-neutral-950 dark:text-white whitespace-nowrap shrink-0">
          PWXGlobal
        </a>
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={onToggleDarkMode}
            aria-label={darkMode ? 'Switch to light theme' : 'Switch to dark theme'}
            className="inline-flex items-center gap-2 px-3 py-1.5 text-xs font-medium text-neutral-700 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-[#19231E] rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            {darkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            <span>{darkMode ? 'Light' : 'Dark'}</span>
          </button>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center px-6 py-12">
        <div className="w-full max-w-4xl grid grid-cols-1 lg:grid-cols-2 items-stretch bg-white dark:bg-[#111714] border border-neutral-200 dark:border-[#212D27] rounded-2xl overflow-hidden">
          {/* Brand Panel */}
          <div className="p-8 lg:p-10 flex flex-col justify-between bg-[#F0F4F1] dark:bg-[#0E1411] border-b lg:border-b-0 lg:border-r border-neutral-200 dark:border-[#212D27]">
            <div>
              <div className="w-28 h-28 bg-white rounded-2xl border border-neutral-200 dark:border-neutral-700 p-3 flex items-center justify-center">
                <img
                  src="/assets/aistudio/New_Project__1__a335269c.png"
                  alt="PWX Global logo"
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-contain"
                />
              </div>
              <h1 className="mt-7 text-3xl font-display font-bold tracking-tight text-neutral-950 dark:text-white leading-tight">
                Stream Run Controller
              </h1>
              <p className="mt-3 text-sm text-neutral-600 dark:text-neutral-300 leading-relaxed max-w-sm">
                Private broadcast dashboard from PWXGlobal for controlling live Streamrun instances, input switches, BRB failover, output destinations, and credits.
              </p>
            </div>

            <div className="mt-10 pt-6 border-t border-neutral-200/80 dark:border-[#212D27] space-y-2 text-xs text-neutral-600 dark:text-neutral-400">
              <div className="flex items-center justify-between gap-4">
                <span>API Target</span>
                <span className="font-mono text-neutral-900 dark:text-neutral-200">streamrun.com/api/v1</span>
              </div>
              <div className="flex items-center justify-between gap-4">
                <span>Deployment</span>
                <span className="text-neutral-900 dark:text-neutral-200">Cloudflare Workers &amp; GitHub</span>
              </div>
              <div className="flex items-center justify-between gap-4">
                <span>Streamrun Key</span>
                <span className={authStatus.streamrunConfigured ? 'text-[#166534] dark:text-[#4ADE80] font-medium' : 'text-[#B45309] dark:text-[#FBBF24] font-medium'}>
                  {authStatus.streamrunConfigured ? `Configured (${authStatus.streamrunKeySuffix})` : 'Not set yet'}
                </span>
              </div>
            </div>
          </div>

          {/* Auth Form Panel */}
          <div className="p-8 lg:p-10 flex flex-col justify-center">
            <div className="flex items-center gap-2 text-xs font-medium text-[#166534] dark:text-[#4ADE80]">
              <Lock className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{isSetup ? 'First-run admin setup' : 'Operator sign in'}</span>
            </div>
            <h2 className="mt-2 text-2xl font-display font-semibold tracking-tight text-neutral-950 dark:text-white">
              {isSetup ? 'Create admin login' : 'Sign in to continue'}
            </h2>
            <p className="mt-1.5 text-sm text-neutral-600 dark:text-neutral-400">
              {isSetup
                ? 'No server password secret is configured yet. Set an admin login for this preview session, or configure ADMIN_EMAIL and ADMIN_PASSWORD as server secrets.'
                : 'Enter your PWXGlobal operator credentials to access live stream controls.'}
            </p>

            {error && (
              <div
                role="alert"
                className="mt-5 px-3.5 py-2.5 text-sm text-[#991B1B] dark:text-[#FCA5A5] bg-[#FEF2F2] dark:bg-[#2B1414] border border-[#FECACA] dark:border-[#5C2424] rounded-lg"
              >
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-6 space-y-4">
              <div>
                <label
                  htmlFor="login-email"
                  className="block text-sm font-medium text-neutral-800 dark:text-neutral-200 mb-1.5"
                >
                  Email address
                </label>
                <input
                  id="login-email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@pwxglobal.co.uk"
                  className="w-full px-3.5 py-2.5 text-sm bg-white dark:bg-[#0B0F0D] border border-neutral-300 dark:border-[#2A3831] rounded-lg text-neutral-950 dark:text-white placeholder:text-neutral-400 focus:outline-none focus:ring-2 focus:ring-[#166534]/40 focus:border-[#166534]"
                />
              </div>

              <div>
                <label
                  htmlFor="login-password"
                  className="block text-sm font-medium text-neutral-800 dark:text-neutral-200 mb-1.5"
                >
                  Password
                </label>
                <div className="relative">
                  <input
                    id="login-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete={isSetup ? 'new-password' : 'current-password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={isSetup ? 'At least 8 characters' : 'Enter password'}
                    className="w-full pl-3.5 pr-10 py-2.5 text-sm bg-white dark:bg-[#0B0F0D] border border-neutral-300 dark:border-[#2A3831] rounded-lg text-neutral-950 dark:text-white placeholder:text-neutral-400 focus:outline-none focus:ring-2 focus:ring-[#166534]/40 focus:border-[#166534]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-neutral-500 hover:text-neutral-800 dark:hover:text-neutral-200"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              {isSetup && (
                <>
                  <div>
                    <label
                      htmlFor="confirm-password"
                      className="block text-sm font-medium text-neutral-800 dark:text-neutral-200 mb-1.5"
                    >
                      Confirm password
                    </label>
                    <input
                      id="confirm-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      required
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Re-enter password"
                      className="w-full px-3.5 py-2.5 text-sm bg-white dark:bg-[#0B0F0D] border border-neutral-300 dark:border-[#2A3831] rounded-lg text-neutral-950 dark:text-white placeholder:text-neutral-400 focus:outline-none focus:ring-2 focus:ring-[#166534]/40 focus:border-[#166534]"
                    />
                  </div>

                  {!authStatus.streamrunConfigured && (
                    <div>
                      <label
                        htmlFor="setup-streamrun-key"
                        className="block text-sm font-medium text-neutral-800 dark:text-neutral-200 mb-1.5"
                      >
                        Streamrun API key <span className="font-normal text-neutral-500">(optional now)</span>
                      </label>
                      <input
                        id="setup-streamrun-key"
                        type="password"
                        autoComplete="off"
                        value={streamrunApiKey}
                        onChange={(e) => setStreamrunApiKey(e.target.value)}
                        placeholder="Kept in server memory for this session"
                        className="w-full px-3.5 py-2.5 text-sm font-mono bg-white dark:bg-[#0B0F0D] border border-neutral-300 dark:border-[#2A3831] rounded-lg text-neutral-950 dark:text-white placeholder:font-sans placeholder:text-neutral-400 focus:outline-none focus:ring-2 focus:ring-[#166534]/40 focus:border-[#166534]"
                      />
                    </div>
                  )}
                </>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full mt-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#166534] hover:bg-[#115216] focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-[#166534] rounded-lg transition-colors disabled:opacity-60"
              >
                {submitting
                  ? isSetup
                    ? 'Saving & signing in…'
                    : 'Signing in…'
                  : isSetup
                  ? 'Save Admin Login'
                  : 'Sign In'}
              </button>
            </form>

            <div className="mt-6 pt-5 border-t border-neutral-100 dark:border-[#1D2722]">
              <BrandMark size="sm" subtitle="Cloudflare Workers compatible · Sessions kept in memory" />
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
