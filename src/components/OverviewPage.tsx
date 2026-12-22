import { useState } from 'react';
import {
  ArrowUpRight,
  Play,
  RotateCw,
  Square,
  StopCircle,
} from 'lucide-react';
import type {
  CreditsResponse,
  GoStatusResponse,
  NavPage,
  StreamrunConfiguration,
  StreamrunInstance,
} from '../../shared/types';
import {
  formatCents,
  formatDateTime,
  getConfigName,
  getInstanceId,
  getInstanceName,
  getInstanceStatus,
  getStatusDotClass,
  getStatusTextClass,
} from '../lib/format';
import { ConfirmDialog } from './ConfirmDialog';

interface OverviewPageProps {
  streamrunConfigured: boolean;
  loading: boolean;
  credits: CreditsResponse | null;
  goStatus: GoStatusResponse | null;
  instances: StreamrunInstance[];
  configurations: StreamrunConfiguration[];
  busyKey: string | null;
  onStartGo: () => void;
  onStopGo: () => void;
  onStopInstance: (instanceId: string) => void;
  onStopAllInstances: () => void;
  onRestartInstance: (instanceId: string) => void;
  onLaunchConfig: (configId: string, autoStop: boolean | undefined) => void;
  onOpenControl: (instanceId?: string) => void;
  onNavigate: (page: NavPage) => void;
}

export function OverviewPage({
  streamrunConfigured,
  loading,
  credits,
  goStatus,
  instances,
  configurations,
  busyKey,
  onStartGo,
  onStopGo,
  onStopInstance,
  onStopAllInstances,
  onRestartInstance,
  onLaunchConfig,
  onOpenControl,
  onNavigate,
}: OverviewPageProps) {
  const [confirmStopAll, setConfirmStopAll] = useState(false);
  const [confirmStopId, setConfirmStopId] = useState<string | null>(null);

  if (!streamrunConfigured) {
    return (
      <div className="bg-white dark:bg-[#111714] border border-neutral-200 dark:border-[#212D27] rounded-xl p-8 max-w-2xl">
        <h2 className="text-xl font-display font-semibold text-neutral-950 dark:text-white">
          Connect your Streamrun API key
        </h2>
        <p className="mt-2 text-sm text-neutral-600 dark:text-neutral-300 leading-relaxed">
          Configure <code className="px-1.5 py-0.5 text-xs bg-neutral-100 dark:bg-[#1A241F] rounded">STREAMRUN_API_KEY</code> in your server environment or Cloudflare Worker secrets, or paste it for this active preview session in settings to load credits, configurations, and live instances.
        </p>
        <div className="mt-6 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => onNavigate('deployment')}
            className="px-4 py-2 text-sm font-semibold text-white bg-[#166534] hover:bg-[#115216] rounded-lg transition-colors whitespace-nowrap"
          >
            Open Cloudflare &amp; Settings
          </button>
          <a
            href="https://streamrun.com/docs"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-neutral-700 dark:text-neutral-200 bg-neutral-100 dark:bg-[#19231E] hover:bg-neutral-200 dark:hover:bg-[#23312A] rounded-lg transition-colors whitespace-nowrap"
          >
            <span>Streamrun API Docs</span>
            <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
          </a>
        </div>
      </div>
    );
  }

  const runningCount =
    typeof credits?.runningStreamsCount === 'number'
      ? credits.runningStreamsCount
      : instances.length;

  const goRunning = Boolean(goStatus?.running);
  const goAvailable = goStatus?.available !== false;
  const goStateLabel = goRunning
    ? 'Running'
    : goStatus?.available === false
    ? 'Unavailable'
    : 'Stopped';

  return (
    <div className="space-y-6">
      {/* Executive Metric Strip */}
      <section
        aria-label="Account summary"
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 bg-white dark:bg-[#111714] border border-neutral-200 dark:border-[#212D27] rounded-xl divide-y sm:divide-y-0 sm:divide-x divide-neutral-200 dark:divide-[#212D27]"
      >
        <div className="p-5">
          <div className="text-xs font-medium text-neutral-500 dark:text-neutral-400">
            Real-time credits
          </div>
          <div className="mt-2 text-2xl font-display font-semibold text-neutral-950 dark:text-white tabular-nums">
            {loading && !credits ? '—' : formatCents(credits?.creditsRemainingRealtimeCents ?? credits?.creditsRemainingCents)}
          </div>
          <div className="mt-1 text-xs text-neutral-500 dark:text-neutral-400 tabular-nums">
            Settled balance: {formatCents(credits?.creditsRemainingCents)}
          </div>
        </div>

        <div className="p-5">
          <div className="text-xs font-medium text-neutral-500 dark:text-neutral-400">
            Running instances
          </div>
          <div className="mt-2 text-2xl font-display font-semibold text-neutral-950 dark:text-white tabular-nums">
            {loading && instances.length === 0 && !credits ? '—' : runningCount}
          </div>
          <div className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
            {configurations.length} saved configuration{configurations.length === 1 ? '' : 's'}
          </div>
        </div>

        <div className="p-5">
          <div className="text-xs font-medium text-neutral-500 dark:text-neutral-400">
            Accrued live cost
          </div>
          <div className="mt-2 text-2xl font-display font-semibold text-neutral-950 dark:text-white tabular-nums">
            {loading && !credits ? '—' : formatCents(credits?.runningStreamsCostCents)}
          </div>
          <div className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
            Billed upon instance stop
          </div>
        </div>

        <div className="p-5">
          <div className="text-xs font-medium text-neutral-500 dark:text-neutral-400">
            Streamrun Go
          </div>
          <div className="mt-2 flex items-center gap-2">
            <span
              className={`h-2 w-2 rounded-full ${goRunning ? 'bg-[#16A34A]' : 'bg-neutral-400 dark:bg-neutral-600'}`}
              aria-hidden="true"
            />
            <span className="text-2xl font-display font-semibold text-neutral-950 dark:text-white">
              {loading && !goStatus ? '—' : goStateLabel}
            </span>
          </div>
          <div className="mt-1 text-xs font-mono text-neutral-500 dark:text-neutral-400 truncate">
            {goStatus?.instanceId ? `ID ${goStatus.instanceId}` : 'No active session'}
          </div>
        </div>
      </section>

      {/* Streamrun Go Control Strip */}
      <section className="bg-white dark:bg-[#111714] border border-neutral-200 dark:border-[#212D27] rounded-xl p-6">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div className="min-w-0">
            <h2 className="text-base font-display font-semibold text-neutral-950 dark:text-white">
              Streamrun Go Session
            </h2>
            <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-400">
              {goRunning
                ? 'Your Streamrun Go broadcast server is running. Open Live Control to switch inputs or toggle BRB.'
                : goAvailable
                ? 'Start your saved Streamrun Go setup with one click without opening the full editor.'
                : 'Streamrun Go requires an active Streamrun Go subscription or trial on this account.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {goRunning ? (
              <>
                <button
                  type="button"
                  onClick={() => onOpenControl(goStatus?.instanceId || undefined)}
                  className="px-4 py-2 text-sm font-semibold text-white bg-[#166534] hover:bg-[#115216] rounded-lg transition-colors whitespace-nowrap"
                >
                  Open Live Control
                </button>
                <button
                  type="button"
                  onClick={onStopGo}
                  disabled={busyKey === 'go-stop'}
                  className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-[#991B1B] dark:text-[#FCA5A5] bg-[#FEF2F2] dark:bg-[#2B1414] hover:bg-[#FEE2E2] dark:hover:bg-[#3A1C1C] border border-[#FECACA] dark:border-[#5C2424] rounded-lg transition-colors whitespace-nowrap disabled:opacity-60"
                >
                  <Square className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{busyKey === 'go-stop' ? 'Stopping…' : 'Stop Go'}</span>
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={onStartGo}
                disabled={!goAvailable || busyKey === 'go-start'}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-[#166534] hover:bg-[#115216] rounded-lg transition-colors whitespace-nowrap disabled:opacity-50"
              >
                <Play className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{busyKey === 'go-start' ? 'Starting…' : 'Start Streamrun Go'}</span>
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Active Instances Table */}
      <section className="bg-white dark:bg-[#111714] border border-neutral-200 dark:border-[#212D27] rounded-xl overflow-hidden">
        <div className="px-6 py-4 flex items-center justify-between gap-4 border-b border-neutral-200 dark:border-[#212D27]">
          <div>
            <h2 className="text-base font-display font-semibold text-neutral-950 dark:text-white">
              Active instances
            </h2>
            <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
              Running Streamrun servers billed per minute while active
            </p>
          </div>
          {instances.length > 0 && (
            <button
              type="button"
              onClick={() => setConfirmStopAll(true)}
              disabled={busyKey === 'stop-all'}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#991B1B] dark:text-[#FCA5A5] bg-[#FEF2F2] dark:bg-[#2B1414] hover:bg-[#FEE2E2] dark:hover:bg-[#3A1C1C] border border-[#FECACA] dark:border-[#5C2424] rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <StopCircle className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Stop all</span>
            </button>
          )}
        </div>

        {loading && instances.length === 0 ? (
          <div className="p-6 space-y-3">
            {[1, 2].map((n) => (
              <div key={n} className="h-10 bg-neutral-100 dark:bg-[#19231E] rounded-lg animate-pulse" />
            ))}
          </div>
        ) : instances.length === 0 ? (
          <div className="px-6 py-10 text-center">
            <p className="text-sm font-medium text-neutral-900 dark:text-neutral-100">
              No instances running right now
            </p>
            <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
              Start Streamrun Go above or launch a saved configuration below.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-neutral-200 dark:border-[#212D27] text-xs font-medium text-neutral-500 dark:text-neutral-400">
                  <th className="py-3 px-6">Instance</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Instance ID</th>
                  <th className="py-3 px-4">Started</th>
                  <th className="py-3 px-6 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-100 dark:divide-[#1C2621] text-sm">
                {instances.map((inst) => {
                  const id = getInstanceId(inst);
                  const status = getInstanceStatus(inst);
                  return (
                    <tr
                      key={id}
                      className="hover:bg-neutral-50/80 dark:hover:bg-[#151E19] transition-colors"
                    >
                      <td className="py-3 px-6 font-medium text-neutral-950 dark:text-white whitespace-nowrap">
                        {getInstanceName(inst)}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span className={`inline-flex items-center gap-2 text-xs font-medium ${getStatusTextClass(status)}`}>
                          <span className={`h-2 w-2 rounded-full ${getStatusDotClass(status)}`} aria-hidden="true" />
                          {status}
                        </span>
                      </td>
                      <td className="py-3 px-4 font-mono text-xs text-neutral-600 dark:text-neutral-400 whitespace-nowrap">
                        {id}
                      </td>
                      <td className="py-3 px-4 text-xs text-neutral-600 dark:text-neutral-400 tabular-nums whitespace-nowrap">
                        {formatDateTime(inst.startedAt || inst.createdAt)}
                      </td>
                      <td className="py-3 px-6 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => onOpenControl(id)}
                            className="px-2.5 py-1.5 text-xs font-medium text-[#166534] dark:text-[#6EE79A] hover:bg-[#EAF3ED] dark:hover:bg-[#16291D] rounded-md transition-colors"
                          >
                            Control
                          </button>
                          <button
                            type="button"
                            onClick={() => onRestartInstance(id)}
                            disabled={busyKey === `restart-${id}`}
                            aria-label={`Restart ${getInstanceName(inst)}`}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-[#1E2924] rounded-md transition-colors disabled:opacity-60"
                          >
                            <RotateCw className="h-3 w-3" aria-hidden="true" />
                            <span>Restart</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmStopId(id)}
                            disabled={busyKey === `stop-${id}`}
                            className="px-2.5 py-1.5 text-xs font-medium text-[#B91C1C] dark:text-[#FCA5A5] hover:bg-[#FEF2F2] dark:hover:bg-[#2B1414] rounded-md transition-colors disabled:opacity-60"
                          >
                            Stop
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Configurations Quick Launch */}
      <section className="bg-white dark:bg-[#111714] border border-neutral-200 dark:border-[#212D27] rounded-xl overflow-hidden">
        <div className="px-6 py-4 flex items-center justify-between gap-4 border-b border-neutral-200 dark:border-[#212D27]">
          <div>
            <h2 className="text-base font-display font-semibold text-neutral-950 dark:text-white">
              Saved configurations
            </h2>
            <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
              Quickly launch an instance with auto-stop protection
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('configurations')}
            className="text-xs font-medium text-[#166534] dark:text-[#6EE79A] hover:underline whitespace-nowrap shrink-0"
          >
            View all
          </button>
        </div>

        {configurations.length === 0 ? (
          <div className="px-6 py-8 text-center text-sm text-neutral-500 dark:text-neutral-400">
            No configurations found on this Streamrun account.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-neutral-200 dark:border-[#212D27] text-xs font-medium text-neutral-500 dark:text-neutral-400">
                  <th className="py-3 px-6">Name</th>
                  <th className="py-3 px-4">Configuration ID</th>
                  <th className="py-3 px-4">Updated</th>
                  <th className="py-3 px-6 text-right">Launch</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-100 dark:divide-[#1C2621] text-sm">
                {configurations.slice(0, 6).map((config) => (
                  <tr
                    key={config.id}
                    className="hover:bg-neutral-50/80 dark:hover:bg-[#151E19] transition-colors"
                  >
                    <td className="py-3 px-6 font-medium text-neutral-950 dark:text-white">
                      {getConfigName(config)}
                    </td>
                    <td className="py-3 px-4 font-mono text-xs text-neutral-600 dark:text-neutral-400">
                      {config.id}
                    </td>
                    <td className="py-3 px-4 text-xs text-neutral-600 dark:text-neutral-400 tabular-nums">
                      {formatDateTime(config.updatedAt || config.createdAt)}
                    </td>
                    <td className="py-3 px-6 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => onLaunchConfig(config.id, true)}
                        disabled={busyKey === `launch-${config.id}`}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#166534] hover:bg-[#115216] rounded-md transition-colors disabled:opacity-60"
                      >
                        <Play className="h-3 w-3" aria-hidden="true" />
                        <span>{busyKey === `launch-${config.id}` ? 'Launching…' : 'Launch'}</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <ConfirmDialog
        open={confirmStopAll}
        title="Stop all running instances?"
        description="This immediately shuts down every active Streamrun server on this account and stops any live broadcasts."
        confirmLabel="Stop all instances"
        destructive
        loading={busyKey === 'stop-all'}
        onCancel={() => setConfirmStopAll(false)}
        onConfirm={() => {
          setConfirmStopAll(false);
          onStopAllInstances();
        }}
      />

      <ConfirmDialog
        open={Boolean(confirmStopId)}
        title="Stop this instance?"
        description="Stopping this Streamrun server disconnects any active output destinations immediately."
        confirmLabel="Stop instance"
        destructive
        loading={Boolean(confirmStopId && busyKey === `stop-${confirmStopId}`)}
        onCancel={() => setConfirmStopId(null)}
        onConfirm={() => {
          if (confirmStopId) {
            const target = confirmStopId;
            setConfirmStopId(null);
            onStopInstance(target);
          }
        }}
      />
    </div>
  );
}
