import { type FormEvent, useState } from 'react';
import { ArrowUpRight, Check, Copy, KeyRound } from 'lucide-react';
import type { AuthStatus } from '../../shared/types';
import { api, ApiError } from '../lib/api';
import { formatCents } from '../lib/format';

interface DeploymentPageProps {
  authStatus: AuthStatus;
  onStatusChange: (next: AuthStatus) => void;
  onNotify: (tone: 'success' | 'error' | 'info', message: string) => void;
  onRefreshData: () => Promise<void>;
}

const WRANGLER_SECRETS_CMD = `npx wrangler secret put STREAMRUN_API_KEY
npx wrangler secret put ADMIN_EMAIL
npx wrangler secret put ADMIN_PASSWORD
npx wrangler secret put SESSION_SECRET`;

const WRANGLER_PREVIEW = `name = "pwxglobal-streamrun-controller"
main = "worker/index.ts"
compatibility_date = "2026-04-01"
compatibility_flags = ["nodejs_compat"]

[assets]
directory = "./dist"
binding = "ASSETS"
not_found_handling = "single-page-application"
run_worker_first = ["/api/*"]`;

export function DeploymentPage({
  authStatus,
  onStatusChange,
  onNotify,
  onRefreshData,
}: DeploymentPageProps) {
  const [sessionKeyInput, setSessionKeyInput] = useState('');
  const [savingKey, setSavingKey] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 2000);
    } catch {
      onNotify('error', 'Clipboard copy is not available in this browser.');
    }
  };

  const handleSaveSessionKey = async (e: FormEvent) => {
    e.preventDefault();
    setSavingKey(true);
    try {
      const next = await api.setSessionStreamrunKey(sessionKeyInput.trim());
      onStatusChange(next);
      setSessionKeyInput('');
      setTestResult(null);
      onNotify(
        'success',
        next.streamrunConfigured
          ? 'Streamrun API key updated in server memory for this session.'
          : 'Session Streamrun API key cleared.'
      );
      if (next.streamrunConfigured) {
        await onRefreshData();
      }
    } catch (err) {
      onNotify('error', err instanceof ApiError ? err.message : 'Could not update API key.');
    } finally {
      setSavingKey(false);
    }
  };

  const handleClearSessionKey = async () => {
    setSavingKey(true);
    try {
      const next = await api.setSessionStreamrunKey('');
      onStatusChange(next);
      setTestResult(null);
      onNotify('info', 'Cleared session API key.');
    } catch (err) {
      onNotify('error', err instanceof ApiError ? err.message : 'Could not clear API key.');
    } finally {
      setSavingKey(false);
    }
  };

  const handleTestConnection = async () => {
    setTesting(true);
    setTestResult(null);
    try {
      const credits = await api.getCredits();
      const bal = formatCents(credits.creditsRemainingRealtimeCents ?? credits.creditsRemainingCents);
      setTestResult(`Connected successfully · Real-time balance: ${bal}`);
      onNotify('success', 'Streamrun API connection verified.');
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'Connection failed.';
      setTestResult(`Connection failed · ${msg}`);
      onNotify('error', msg);
    } finally {
      setTesting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Streamrun API Connection */}
      <section className="bg-white dark:bg-[#111714] border border-neutral-200 dark:border-[#212D27] rounded-xl p-6">
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <KeyRound className="h-4 w-4 text-[#166534] dark:text-[#4ADE80]" aria-hidden="true" />
              <h2 className="text-base font-display font-semibold text-neutral-950 dark:text-white">
                Streamrun API connection
              </h2>
            </div>
            <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-400">
              All API requests are proxied server-side to <code className="font-mono text-xs">https://streamrun.com/api/v1</code>. Your API key is never exposed to browser JavaScript.
            </p>
          </div>
          <a
            href="https://streamrun.com/docs"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#166534] dark:text-[#6EE79A] hover:underline whitespace-nowrap shrink-0"
          >
            <span>Open API docs</span>
            <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
          </a>
        </div>

        <div className="mt-5 grid grid-cols-1 sm:grid-cols-3 gap-4 py-4 border-y border-neutral-100 dark:border-[#1E2924] text-sm">
          <div>
            <div className="text-xs text-neutral-500 dark:text-neutral-400">Status</div>
            <div
              className={`mt-1 font-medium ${
                authStatus.streamrunConfigured
                  ? 'text-[#166534] dark:text-[#4ADE80]'
                  : 'text-[#B45309] dark:text-[#FBBF24]'
              }`}
            >
              {authStatus.streamrunConfigured ? 'Configured' : 'Missing key'}
            </div>
          </div>
          <div>
            <div className="text-xs text-neutral-500 dark:text-neutral-400">Source</div>
            <div className="mt-1 font-medium text-neutral-950 dark:text-white">
              {authStatus.streamrunSource === 'env'
                ? 'Server secret (env)'
                : authStatus.streamrunSource === 'session'
                ? 'Session memory'
                : 'Not configured'}
            </div>
          </div>
          <div>
            <div className="text-xs text-neutral-500 dark:text-neutral-400">Key fingerprint</div>
            <div className="mt-1 font-mono text-xs text-neutral-800 dark:text-neutral-200">
              {authStatus.streamrunKeySuffix || '—'}
            </div>
          </div>
        </div>

        {authStatus.streamrunSource !== 'env' ? (
          <form onSubmit={handleSaveSessionKey} className="mt-5 space-y-3">
            <label
              htmlFor="session-streamrun-key"
              className="block text-xs font-medium text-neutral-700 dark:text-neutral-300"
            >
              {authStatus.streamrunSource === 'session'
                ? 'Replace session Streamrun API key'
                : 'Set Streamrun API key for this server session'}
            </label>
            <div className="flex flex-col sm:flex-row gap-2.5">
              <input
                id="session-streamrun-key"
                type="password"
                autoComplete="off"
                value={sessionKeyInput}
                onChange={(e) => setSessionKeyInput(e.target.value)}
                placeholder="Paste your Streamrun API key"
                className="flex-1 px-3 py-2 text-sm font-mono bg-white dark:bg-[#0B0F0D] border border-neutral-300 dark:border-[#2A3831] rounded-lg text-neutral-950 dark:text-white placeholder:font-sans"
              />
              <button
                type="submit"
                disabled={savingKey || !sessionKeyInput.trim()}
                className="px-4 py-2 text-sm font-semibold text-white bg-[#166534] hover:bg-[#115216] rounded-lg whitespace-nowrap disabled:opacity-50"
              >
                {savingKey ? 'Saving…' : 'Save key'}
              </button>
              {authStatus.streamrunSource === 'session' && (
                <button
                  type="button"
                  onClick={handleClearSessionKey}
                  disabled={savingKey}
                  className="px-4 py-2 text-sm font-medium text-neutral-700 dark:text-neutral-200 bg-neutral-100 dark:bg-[#19231E] hover:bg-neutral-200 dark:hover:bg-[#23312A] rounded-lg whitespace-nowrap"
                >
                  Clear
                </button>
              )}
            </div>
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              For permanent production hosting, store <code className="font-mono">STREAMRUN_API_KEY</code> as an encrypted environment secret instead of pasting it here.
            </p>
          </form>
        ) : (
          <p className="mt-4 text-xs text-neutral-500 dark:text-neutral-400">
            Managed by your server environment secret (<code className="font-mono">STREAMRUN_API_KEY</code>). Rotate it inside your host or Cloudflare Workers secrets panel.
          </p>
        )}

        <div className="mt-5 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={handleTestConnection}
            disabled={testing || !authStatus.streamrunConfigured}
            className="px-4 py-2 text-xs font-medium text-neutral-800 dark:text-neutral-100 bg-neutral-100 dark:bg-[#19231E] hover:bg-neutral-200 dark:hover:bg-[#23312A] rounded-lg transition-colors whitespace-nowrap disabled:opacity-50"
          >
            {testing ? 'Testing…' : 'Test API connection'}
          </button>
          {testResult && (
            <span className="text-xs text-neutral-700 dark:text-neutral-300 tabular-nums">
              {testResult}
            </span>
          )}
        </div>
      </section>

      {/* Cloudflare Workers + GitHub Build Setup */}
      <section className="bg-white dark:bg-[#111714] border border-neutral-200 dark:border-[#212D27] rounded-xl p-6 space-y-6">
        <div>
          <h2 className="text-base font-display font-semibold text-neutral-950 dark:text-white">
            Cloudflare Workers GitHub build
          </h2>
          <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-400">
            This repository ships ready for Cloudflare Workers Builds using <code className="font-mono text-xs">wrangler.toml</code>, <code className="font-mono text-xs">worker/index.ts</code>, and <code className="font-mono text-xs">.github/workflows/deploy-cloudflare.yml</code>. Active runtime: <strong className="text-neutral-950 dark:text-white">{authStatus.runtime === 'cloudflare' ? 'Cloudflare Workers' : 'Node.js preview'}</strong>.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
          <div className="p-4 rounded-lg bg-neutral-50 dark:bg-[#0E1411] border border-neutral-200 dark:border-[#1E2924]">
            <div className="text-xs text-neutral-500 dark:text-neutral-400">Build command</div>
            <div className="mt-1 font-mono text-sm font-medium text-neutral-950 dark:text-white">
              npm run build
            </div>
          </div>
          <div className="p-4 rounded-lg bg-neutral-50 dark:bg-[#0E1411] border border-neutral-200 dark:border-[#1E2924]">
            <div className="text-xs text-neutral-500 dark:text-neutral-400">Deploy command</div>
            <div className="mt-1 font-mono text-sm font-medium text-neutral-950 dark:text-white">
              npx wrangler deploy
            </div>
          </div>
          <div className="p-4 rounded-lg bg-neutral-50 dark:bg-[#0E1411] border border-neutral-200 dark:border-[#1E2924]">
            <div className="text-xs text-neutral-500 dark:text-neutral-400">Worker entry</div>
            <div className="mt-1 font-mono text-sm font-medium text-neutral-950 dark:text-white">
              worker/index.ts
            </div>
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between gap-4 mb-2">
            <h3 className="text-sm font-medium text-neutral-900 dark:text-white">
              1. Set encrypted Cloudflare Worker secrets
            </h3>
            <button
              type="button"
              onClick={() => handleCopy('secrets', WRANGLER_SECRETS_CMD)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#166534] dark:text-[#6EE79A] hover:underline whitespace-nowrap"
            >
              {copiedId === 'secrets' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              <span>{copiedId === 'secrets' ? 'Copied' : 'Copy commands'}</span>
            </button>
          </div>
          <pre className="p-4 rounded-lg bg-[#0E1411] text-[#D7E6DC] text-xs font-mono overflow-x-auto leading-relaxed">
            {WRANGLER_SECRETS_CMD}
          </pre>
        </div>

        <div>
          <div className="flex items-center justify-between gap-4 mb-2">
            <h3 className="text-sm font-medium text-neutral-900 dark:text-white">
              2. Included wrangler.toml configuration
            </h3>
            <button
              type="button"
              onClick={() => handleCopy('wrangler', WRANGLER_PREVIEW)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#166534] dark:text-[#6EE79A] hover:underline whitespace-nowrap"
            >
              {copiedId === 'wrangler' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              <span>{copiedId === 'wrangler' ? 'Copied' : 'Copy config'}</span>
            </button>
          </div>
          <pre className="p-4 rounded-lg bg-[#0E1411] text-[#D7E6DC] text-xs font-mono overflow-x-auto leading-relaxed">
            {WRANGLER_PREVIEW}
          </pre>
        </div>

        <div className="pt-2 border-t border-neutral-100 dark:border-[#1E2924] text-xs text-neutral-600 dark:text-neutral-400 leading-relaxed">
          For automated GitHub Actions deploys, add <code className="font-mono">CLOUDFLARE_API_TOKEN</code> and <code className="font-mono">CLOUDFLARE_ACCOUNT_ID</code> to your GitHub repository secrets. Pushes to <code className="font-mono">main</code> will type-check, build, and deploy automatically.
        </div>
      </section>
    </div>
  );
}
