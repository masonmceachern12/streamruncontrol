import { useState } from 'react';
import { Play, Search, X } from 'lucide-react';
import type { StreamrunConfiguration, StreamrunInstance } from '../../shared/types';
import { api, ApiError } from '../lib/api';
import {
  formatDateTime,
  getConfigName,
  getInstanceId,
  getInstanceName,
  getInstanceStatus,
  getStatusDotClass,
  getStatusTextClass,
} from '../lib/format';

interface ConfigurationsPageProps {
  streamrunConfigured: boolean;
  loading: boolean;
  configurations: StreamrunConfiguration[];
  busyKey: string | null;
  onLaunchConfig: (configId: string, autoStop: boolean | undefined) => void;
  onOpenControl: (instanceId: string) => void;
  onNotify: (tone: 'success' | 'error' | 'info', message: string) => void;
}

export function ConfigurationsPage({
  streamrunConfigured,
  loading,
  configurations,
  busyKey,
  onLaunchConfig,
  onOpenControl,
  onNotify,
}: ConfigurationsPageProps) {
  const [search, setSearch] = useState('');
  const [launchTarget, setLaunchTarget] = useState<StreamrunConfiguration | null>(null);
  const [autoStopMode, setAutoStopMode] = useState<'default' | 'true' | 'false'>('true');
  const [inspectedConfig, setInspectedConfig] = useState<StreamrunConfiguration | null>(null);
  const [configInstances, setConfigInstances] = useState<StreamrunInstance[]>([]);
  const [loadingInstances, setLoadingInstances] = useState(false);

  const filtered = configurations.filter((c) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      getConfigName(c).toLowerCase().includes(q) ||
      c.id.toLowerCase().includes(q) ||
      (c.description || '').toLowerCase().includes(q)
    );
  });

  const handleInspect = async (config: StreamrunConfiguration) => {
    setInspectedConfig(config);
    setLoadingInstances(true);
    try {
      const list = await api.listConfigurationInstances(config.id);
      setConfigInstances(list);
    } catch (err) {
      setConfigInstances([]);
      onNotify('error', err instanceof ApiError ? err.message : 'Unable to fetch instances for configuration.');
    } finally {
      setLoadingInstances(false);
    }
  };

  const confirmLaunch = () => {
    if (!launchTarget) return;
    const autoStop =
      autoStopMode === 'default' ? undefined : autoStopMode === 'true';
    onLaunchConfig(launchTarget.id, autoStop);
    setLaunchTarget(null);
  };

  if (!streamrunConfigured) {
    return (
      <div className="bg-white dark:bg-[#111714] border border-neutral-200 dark:border-[#212D27] rounded-xl p-8 text-sm text-neutral-600 dark:text-neutral-300">
        Connect your Streamrun API key in Cloudflare &amp; Settings to view and launch configurations.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="relative w-full sm:w-80">
          <Search
            className="h-4 w-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search configurations…"
            className="w-full pl-9 pr-3 py-2 text-sm bg-white dark:bg-[#111714] border border-neutral-200 dark:border-[#212D27] rounded-lg text-neutral-950 dark:text-white placeholder:text-neutral-400 focus:outline-none focus:ring-2 focus:ring-[#166534]/40"
          />
        </div>
        <div className="text-xs text-neutral-500 dark:text-neutral-400 tabular-nums">
          {filtered.length} of {configurations.length} configuration{configurations.length === 1 ? '' : 's'}
        </div>
      </div>

      {/* Table */}
      <div className="bg-white dark:bg-[#111714] border border-neutral-200 dark:border-[#212D27] rounded-xl overflow-hidden">
        {loading && configurations.length === 0 ? (
          <div className="p-6 space-y-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-11 bg-neutral-100 dark:bg-[#19231E] rounded-lg animate-pulse" />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <p className="text-sm font-medium text-neutral-900 dark:text-white">
              {search ? 'No matching configurations' : 'No configurations available'}
            </p>
            <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
              {search
                ? 'Try clearing your search query.'
                : 'Create a configuration in the Streamrun Editor to launch it from this controller.'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-neutral-200 dark:border-[#212D27] text-xs font-medium text-neutral-500 dark:text-neutral-400">
                  <th className="py-3 px-6">Configuration</th>
                  <th className="py-3 px-4">ID</th>
                  <th className="py-3 px-4">Updated</th>
                  <th className="py-3 px-6 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-100 dark:divide-[#1C2621] text-sm">
                {filtered.map((config) => (
                  <tr
                    key={config.id}
                    className="hover:bg-neutral-50/80 dark:hover:bg-[#151E19] transition-colors"
                  >
                    <td className="py-3.5 px-6">
                      <div className="font-medium text-neutral-950 dark:text-white">
                        {getConfigName(config)}
                      </div>
                      {config.description && (
                        <div className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5 truncate max-w-md">
                          {config.description}
                        </div>
                      )}
                    </td>
                    <td className="py-3.5 px-4 font-mono text-xs text-neutral-600 dark:text-neutral-400 whitespace-nowrap">
                      {config.id}
                    </td>
                    <td className="py-3.5 px-4 text-xs text-neutral-600 dark:text-neutral-400 tabular-nums whitespace-nowrap">
                      {formatDateTime(config.updatedAt || config.createdAt)}
                    </td>
                    <td className="py-3.5 px-6 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleInspect(config)}
                          className="px-3 py-1.5 text-xs font-medium text-neutral-700 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-[#1E2924] rounded-md transition-colors"
                        >
                          Instances
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setAutoStopMode('true');
                            setLaunchTarget(config);
                          }}
                          disabled={busyKey === `launch-${config.id}`}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#166534] hover:bg-[#115216] rounded-md transition-colors disabled:opacity-60"
                        >
                          <Play className="h-3 w-3" aria-hidden="true" />
                          <span>{busyKey === `launch-${config.id}` ? 'Launching…' : 'Launch'}</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Per-configuration Running Instances Panel */}
      {inspectedConfig && (
        <section className="bg-white dark:bg-[#111714] border border-neutral-200 dark:border-[#212D27] rounded-xl p-6">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h3 className="text-base font-display font-semibold text-neutral-950 dark:text-white">
                Instances for {getConfigName(inspectedConfig)}
              </h3>
              <p className="text-xs font-mono text-neutral-500 dark:text-neutral-400 mt-0.5">
                {inspectedConfig.id}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setInspectedConfig(null)}
              aria-label="Close instance panel"
              className="p-1 text-neutral-500 hover:text-neutral-900 dark:hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="mt-4">
            {loadingInstances ? (
              <div className="h-12 bg-neutral-100 dark:bg-[#19231E] rounded-lg animate-pulse" />
            ) : configInstances.length === 0 ? (
              <p className="text-sm text-neutral-500 dark:text-neutral-400">
                No running instances for this configuration.
              </p>
            ) : (
              <div className="divide-y divide-neutral-100 dark:divide-[#1C2621]">
                {configInstances.map((inst) => {
                  const id = getInstanceId(inst);
                  const status = getInstanceStatus(inst);
                  return (
                    <div key={id} className="py-3 flex flex-wrap items-center justify-between gap-3 text-sm">
                      <div className="flex items-center gap-3">
                        <span className={`h-2 w-2 rounded-full ${getStatusDotClass(status)}`} aria-hidden="true" />
                        <span className="font-medium text-neutral-950 dark:text-white">{getInstanceName(inst)}</span>
                        <span className={`text-xs font-medium ${getStatusTextClass(status)}`}>{status}</span>
                        <span className="font-mono text-xs text-neutral-500 dark:text-neutral-400">{id}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => onOpenControl(id)}
                        className="text-xs font-medium text-[#166534] dark:text-[#6EE79A] hover:underline"
                      >
                        Open Live Control
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>
      )}

      {/* Launch Options Dialog */}
      {launchTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md bg-white dark:bg-[#121815] border border-neutral-200 dark:border-[#24302A] rounded-xl p-6 shadow-xl">
            <div className="flex items-start justify-between gap-4">
              <h3 className="text-lg font-display font-semibold text-neutral-950 dark:text-white">
                Launch configuration
              </h3>
              <button
                type="button"
                onClick={() => setLaunchTarget(null)}
                aria-label="Close launch dialog"
                className="p-1 text-neutral-500 hover:text-neutral-900 dark:hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-1.5 text-sm text-neutral-600 dark:text-neutral-300">
              Start a new Streamrun server running <strong className="text-neutral-950 dark:text-white">{getConfigName(launchTarget)}</strong>.
            </p>

            <div className="mt-5 space-y-2.5">
              <div className="text-xs font-medium text-neutral-700 dark:text-neutral-300">
                Auto-stop behavior
              </div>
              {[
                {
                  value: 'true' as const,
                  title: 'Auto-stop enabled',
                  desc: 'Stops after 5 min idle or 15 min without input.',
                },
                {
                  value: 'false' as const,
                  title: 'Keep running indefinitely',
                  desc: 'Stays allocated until you stop it manually.',
                },
                {
                  value: 'default' as const,
                  title: 'Follow account default',
                  desc: 'Uses your saved Streamrun account auto-stop rule.',
                },
              ].map((opt) => (
                <label
                  key={opt.value}
                  className={`flex items-start gap-3 p-3 rounded-lg border cursor-pointer transition-colors ${
                    autoStopMode === opt.value
                      ? 'border-[#166534] bg-[#F0F7F2] dark:bg-[#14231A]'
                      : 'border-neutral-200 dark:border-[#24302A] hover:bg-neutral-50 dark:hover:bg-[#17211C]'
                  }`}
                >
                  <input
                    type="radio"
                    name="autoStopMode"
                    checked={autoStopMode === opt.value}
                    onChange={() => setAutoStopMode(opt.value)}
                    className="mt-0.5 accent-[#166534]"
                  />
                  <div>
                    <div className="text-sm font-medium text-neutral-950 dark:text-white">
                      {opt.title}
                    </div>
                    <div className="text-xs text-neutral-500 dark:text-neutral-400">
                      {opt.desc}
                    </div>
                  </div>
                </label>
              ))}
            </div>

            <div className="mt-6 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setLaunchTarget(null)}
                className="px-4 py-2 text-sm font-medium text-neutral-700 dark:text-neutral-200 bg-neutral-100 dark:bg-[#1C2621] hover:bg-neutral-200 dark:hover:bg-[#24302A] rounded-lg"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmLaunch}
                className="px-4 py-2 text-sm font-semibold text-white bg-[#166534] hover:bg-[#115216] rounded-lg"
              >
                Launch instance
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
