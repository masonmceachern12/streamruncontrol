import { type FormEvent, useCallback, useEffect, useState } from 'react';
import {
  Pause,
  Play,
  RefreshCw,
  RotateCw,
  ShieldAlert,
  Square,
  Zap,
} from 'lucide-react';
import type {
  BrbResponse,
  InstanceRequestStatus,
  StreamActionType,
  StreamrunInstance,
  StreamrunOutput,
  StreamrunSwitch,
} from '../../shared/types';
import { api, ApiError } from '../lib/api';
import {
  getInstanceId,
  getInstanceName,
  getInstanceStatus,
  getStatusDotClass,
  getStatusTextClass,
} from '../lib/format';
import { ConfirmDialog } from './ConfirmDialog';

interface LiveControlPageProps {
  instances: StreamrunInstance[];
  selectedInstanceId: string;
  onSelectInstance: (id: string) => void;
  activeRequests: InstanceRequestStatus[];
  onRefreshGlobal: () => void;
  onNotify: (tone: 'success' | 'error' | 'info', message: string) => void;
  onStopInstance: (id: string) => void;
  onRestartInstance: (id: string) => void;
  busyKey: string | null;
}

const RUNTIME_ACTIONS: { value: StreamActionType; label: string; hint: string }[] = [
  { value: 'RELOAD_OVERLAY', label: 'Reload overlay', hint: 'HTML overlay element' },
  { value: 'START_PULL', label: 'Start pull', hint: 'RTMP/SRT input element' },
  { value: 'STOP_PULL', label: 'Stop pull', hint: 'RTMP/SRT input element' },
  { value: 'PLAY', label: 'Play', hint: 'Video player element' },
  { value: 'PAUSE', label: 'Pause', hint: 'Video player element' },
  { value: 'STOP', label: 'Stop', hint: 'Video player element' },
  { value: 'RESTART', label: 'Restart', hint: 'Video player element' },
];

export function LiveControlPage({
  instances,
  selectedInstanceId,
  onSelectInstance,
  activeRequests,
  onRefreshGlobal,
  onNotify,
  onStopInstance,
  onRestartInstance,
  busyKey,
}: LiveControlPageProps) {
  const [instanceDetail, setInstanceDetail] = useState<StreamrunInstance | null>(null);
  const [switches, setSwitches] = useState<StreamrunSwitch[]>([]);
  const [brbState, setBrbState] = useState<boolean | null>(null);
  const [brbSupported, setBrbSupported] = useState<boolean>(true);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [localBusy, setLocalBusy] = useState<string | null>(null);
  const [confirmStop, setConfirmStop] = useState(false);

  // Manual output override inputs
  const [manualOutputId, setManualOutputId] = useState('');
  const [manualDestId, setManualDestId] = useState('');

  // Runtime action form
  const [elementId, setElementId] = useState('');
  const [actionType, setActionType] = useState<StreamActionType>('RELOAD_OVERLAY');
  const [paramsJson, setParamsJson] = useState('{}');

  const selectedInstance =
    instances.find((item) => getInstanceId(item) === selectedInstanceId) || instances[0] || null;
  const activeId = selectedInstance ? getInstanceId(selectedInstance) : selectedInstanceId;

  const loadInstanceControls = useCallback(async (id: string) => {
    if (!id) return;
    setLoadingDetail(true);
    try {
      const [detailRes, switchesRes, brbRes] = await Promise.allSettled([
        api.getInstance(id),
        api.getSwitches(id),
        api.getBrb(id),
      ]);

      if (detailRes.status === 'fulfilled') {
        setInstanceDetail(detailRes.value);
      } else {
        setInstanceDetail(null);
      }

      if (switchesRes.status === 'fulfilled') {
        setSwitches(switchesRes.value);
      } else {
        setSwitches([]);
      }

      if (brbRes.status === 'fulfilled') {
        const b: BrbResponse = brbRes.value || {};
        setBrbSupported(true);
        setBrbState(Boolean(b.active ?? b.enabled ?? b.brb ?? false));
      } else {
        const err = brbRes.reason;
        if (err instanceof ApiError && err.status === 404) {
          setBrbSupported(false);
          setBrbState(null);
        } else {
          setBrbSupported(true);
          setBrbState(null);
        }
      }
    } finally {
      setLoadingDetail(false);
    }
  }, []);

  useEffect(() => {
    if (activeId) {
      loadInstanceControls(activeId);
    }
  }, [activeId, loadInstanceControls]);

  const handleToggleBrb = async (next: boolean) => {
    if (!activeId) return;
    setLocalBusy('brb');
    try {
      await api.setBrb(activeId, next);
      setBrbState(next);
      onNotify('success', next ? 'BRB screen turned on.' : 'BRB screen turned off — back to active input.');
    } catch (err) {
      onNotify('error', err instanceof ApiError ? err.message : 'Could not update BRB state.');
    } finally {
      setLocalBusy(null);
    }
  };

  const handleSwitchInput = async (elementKey: string, inputIndex: number) => {
    if (!activeId) return;
    setLocalBusy(`switch-${elementKey}-${inputIndex}`);
    try {
      await api.setSwitchInput(activeId, elementKey, inputIndex);
      setSwitches((prev) =>
        prev.map((sw) => {
          const swId = sw.elementId || sw.id || '';
          return swId === elementKey ? { ...sw, activeInput: inputIndex } : sw;
        })
      );
      onNotify('success', `Switched active input to ${inputIndex}.`);
    } catch (err) {
      onNotify('error', err instanceof ApiError ? err.message : 'Failed to switch input.');
    } finally {
      setLocalBusy(null);
    }
  };

  const handleAllOutputs = async (desiredState: 'LIVE' | 'OFFLINE') => {
    if (!activeId) return;
    setLocalBusy(`all-out-${desiredState}`);
    try {
      await api.setAllOutputsState(activeId, desiredState);
      onNotify('success', `Set all outputs to ${desiredState}.`);
      await loadInstanceControls(activeId);
    } catch (err) {
      onNotify('error', err instanceof ApiError ? err.message : 'Failed to update outputs.');
    } finally {
      setLocalBusy(null);
    }
  };

  const handleOutputState = async (outputId: string, desiredState: 'LIVE' | 'OFFLINE') => {
    if (!activeId) return;
    setLocalBusy(`out-${outputId}-${desiredState}`);
    try {
      await api.setOutputState(activeId, outputId, desiredState);
      onNotify('success', `Output ${outputId} set to ${desiredState}.`);
      await loadInstanceControls(activeId);
    } catch (err) {
      onNotify('error', err instanceof ApiError ? err.message : 'Failed to update output.');
    } finally {
      setLocalBusy(null);
    }
  };

  const handleDestState = async (
    outputId: string,
    destinationId: string,
    desiredState: 'LIVE' | 'OFFLINE'
  ) => {
    if (!activeId) return;
    setLocalBusy(`dest-${outputId}-${destinationId}-${desiredState}`);
    try {
      await api.setOutputDestinationState(activeId, outputId, destinationId, desiredState);
      onNotify('success', `Destination set to ${desiredState}.`);
      await loadInstanceControls(activeId);
    } catch (err) {
      onNotify('error', err instanceof ApiError ? err.message : 'Failed to update destination output.');
    } finally {
      setLocalBusy(null);
    }
  };

  const handleManualOutputSubmit = (desiredState: 'LIVE' | 'OFFLINE') => {
    const outId = manualOutputId.trim();
    const destId = manualDestId.trim();
    if (!outId) {
      onNotify('error', 'Enter an Output ID first.');
      return;
    }
    if (destId) {
      handleDestState(outId, destId, desiredState);
    } else {
      handleOutputState(outId, desiredState);
    }
  };

  const handleTriggerAction = async (e: FormEvent) => {
    e.preventDefault();
    if (!activeId) return;
    const trimmedElement = elementId.trim();
    if (!trimmedElement) {
      onNotify('error', 'Enter the element ID to target.');
      return;
    }
    let parsedParams: Record<string, unknown> = {};
    if (paramsJson.trim()) {
      try {
        const val = JSON.parse(paramsJson);
        if (!val || typeof val !== 'object' || Array.isArray(val)) {
          onNotify('error', 'Action params must be a JSON object.');
          return;
        }
        parsedParams = val as Record<string, unknown>;
      } catch {
        onNotify('error', 'Invalid JSON in action params.');
        return;
      }
    }

    setLocalBusy('action');
    try {
      await api.triggerAction(activeId, {
        elementId: trimmedElement,
        action: actionType,
        params: parsedParams,
      });
      onNotify('success', `Action ${actionType} accepted for ${trimmedElement}.`);
    } catch (err) {
      onNotify('error', err instanceof ApiError ? err.message : 'Failed to trigger action.');
    } finally {
      setLocalBusy(null);
    }
  };

  const outputs: StreamrunOutput[] = Array.isArray(instanceDetail?.outputs)
    ? instanceDetail.outputs
    : [];

  return (
    <div className="space-y-6">
      {/* Queued Launch Requests */}
      {activeRequests.length > 0 && (
        <div className="bg-white dark:bg-[#111714] border border-neutral-200 dark:border-[#212D27] rounded-xl p-4">
          <div className="text-xs font-medium text-neutral-500 dark:text-neutral-400 mb-2">
            Recent launch requests
          </div>
          <div className="space-y-2">
            {activeRequests.map((req, idx) => {
              const id = req.requestId || req.id || `req-${idx}`;
              const status = (req.status || req.state || 'QUEUED').toUpperCase();
              return (
                <div
                  key={id}
                  className="flex flex-wrap items-center justify-between gap-2 text-sm py-1.5 border-t first:border-t-0 border-neutral-100 dark:border-[#1E2924]"
                >
                  <div className="flex items-center gap-2.5">
                    <span className={`h-2 w-2 rounded-full ${getStatusDotClass(status)}`} aria-hidden="true" />
                    <span className={`text-xs font-medium ${getStatusTextClass(status)}`}>{status}</span>
                    <span className="font-mono text-xs text-neutral-600 dark:text-neutral-400">{id}</span>
                  </div>
                  {req.instanceId && (
                    <button
                      type="button"
                      onClick={() => onSelectInstance(req.instanceId!)}
                      className="text-xs font-medium text-[#166534] dark:text-[#6EE79A] hover:underline"
                    >
                      Open instance {req.instanceId}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {!activeId ? (
        <div className="bg-white dark:bg-[#111714] border border-neutral-200 dark:border-[#212D27] rounded-xl p-8 text-center">
          <h2 className="text-lg font-display font-semibold text-neutral-950 dark:text-white">
            No running instance selected
          </h2>
          <p className="mt-2 text-sm text-neutral-600 dark:text-neutral-400 max-w-md mx-auto">
            Start Streamrun Go or launch a configuration from Overview to control live switches, BRB failover, outputs, and element actions.
          </p>
          <button
            type="button"
            onClick={onRefreshGlobal}
            className="mt-5 inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-neutral-800 dark:text-neutral-100 bg-neutral-100 dark:bg-[#19231E] hover:bg-neutral-200 dark:hover:bg-[#23312A] rounded-lg transition-colors"
          >
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            <span>Check running instances</span>
          </button>
        </div>
      ) : (
        <>
          {/* Active Instance Selector Header */}
          <section className="bg-white dark:bg-[#111714] border border-neutral-200 dark:border-[#212D27] rounded-xl p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
            <div className="flex flex-col sm:flex-row sm:items-center gap-3 min-w-0">
              <div className="min-w-0">
                <label
                  htmlFor="instance-picker"
                  className="block text-xs font-medium text-neutral-500 dark:text-neutral-400 mb-1"
                >
                  Controlled instance
                </label>
                <select
                  id="instance-picker"
                  value={activeId}
                  onChange={(e) => onSelectInstance(e.target.value)}
                  className="w-full sm:w-80 px-3 py-2 text-sm bg-white dark:bg-[#0B0F0D] border border-neutral-300 dark:border-[#2A3831] rounded-lg text-neutral-950 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#166534]/40"
                >
                  {instances.length === 0 ? (
                    <option value={activeId}>{activeId}</option>
                  ) : (
                    instances.map((item) => {
                      const id = getInstanceId(item);
                      return (
                        <option key={id} value={id}>
                          {getInstanceName(item)} ({id.slice(0, 10)})
                        </option>
                      );
                    })
                  )}
                </select>
              </div>
              {selectedInstance && (
                <div className="sm:pt-5 flex items-center gap-2 text-xs font-medium">
                  <span
                    className={`h-2 w-2 rounded-full ${getStatusDotClass(getInstanceStatus(selectedInstance))}`}
                    aria-hidden="true"
                  />
                  <span className={getStatusTextClass(getInstanceStatus(selectedInstance))}>
                    {getInstanceStatus(selectedInstance)}
                  </span>
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => loadInstanceControls(activeId)}
                disabled={loadingDetail}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-neutral-700 dark:text-neutral-200 bg-neutral-100 dark:bg-[#19231E] hover:bg-neutral-200 dark:hover:bg-[#23312A] rounded-lg transition-colors whitespace-nowrap"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loadingDetail ? 'animate-spin' : ''}`} aria-hidden="true" />
                <span>Sync controls</span>
              </button>
              <button
                type="button"
                onClick={() => onRestartInstance(activeId)}
                disabled={busyKey === `restart-${activeId}`}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-neutral-700 dark:text-neutral-200 bg-neutral-100 dark:bg-[#19231E] hover:bg-neutral-200 dark:hover:bg-[#23312A] rounded-lg transition-colors whitespace-nowrap disabled:opacity-60"
              >
                <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Restart</span>
              </button>
              <button
                type="button"
                onClick={() => setConfirmStop(true)}
                disabled={busyKey === `stop-${activeId}`}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#991B1B] dark:text-[#FCA5A5] bg-[#FEF2F2] dark:bg-[#2B1414] hover:bg-[#FEE2E2] dark:hover:bg-[#3A1C1C] border border-[#FECACA] dark:border-[#5C2424] rounded-lg transition-colors whitespace-nowrap disabled:opacity-60"
              >
                <Square className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Stop instance</span>
              </button>
            </div>
          </section>

          {/* BRB + Input Switcher */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-stretch">
            {/* BRB Card */}
            <section className="bg-white dark:bg-[#111714] border border-neutral-200 dark:border-[#212D27] rounded-xl p-6 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between gap-3">
                  <h2 className="text-base font-display font-semibold text-neutral-950 dark:text-white">
                    BRB Failover Screen
                  </h2>
                  <ShieldAlert className="h-4 w-4 text-neutral-400" aria-hidden="true" />
                </div>
                <p className="mt-2 text-sm text-neutral-600 dark:text-neutral-400 leading-relaxed">
                  {brbSupported
                    ? 'Hold your audience on your Be Right Back scene while keeping your selected input active in the background.'
                    : 'BRB control is only available on Streamrun Go instances.'}
                </p>
              </div>

              <div className="mt-6 space-y-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-neutral-500 dark:text-neutral-400">Current state</span>
                  <span
                    className={`font-medium ${
                      brbState
                        ? 'text-[#B45309] dark:text-[#FBBF24]'
                        : brbSupported
                        ? 'text-[#166534] dark:text-[#4ADE80]'
                        : 'text-neutral-500'
                    }`}
                  >
                    {!brbSupported ? 'Not supported' : brbState === null ? 'Unknown' : brbState ? 'BRB Active' : 'Live Input'}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    disabled={!brbSupported || localBusy === 'brb'}
                    onClick={() => handleToggleBrb(true)}
                    className={`px-3 py-2.5 text-sm font-medium rounded-lg border transition-colors whitespace-nowrap disabled:opacity-50 ${
                      brbState === true
                        ? 'bg-[#D97706] text-white border-[#D97706]'
                        : 'bg-white dark:bg-[#0B0F0D] text-neutral-800 dark:text-neutral-200 border-neutral-300 dark:border-[#2A3831] hover:bg-neutral-50 dark:hover:bg-[#19231E]'
                    }`}
                  >
                    Turn BRB On
                  </button>
                  <button
                    type="button"
                    disabled={!brbSupported || localBusy === 'brb'}
                    onClick={() => handleToggleBrb(false)}
                    className={`px-3 py-2.5 text-sm font-medium rounded-lg border transition-colors whitespace-nowrap disabled:opacity-50 ${
                      brbState === false
                        ? 'bg-[#166534] text-white border-[#166534]'
                        : 'bg-white dark:bg-[#0B0F0D] text-neutral-800 dark:text-neutral-200 border-neutral-300 dark:border-[#2A3831] hover:bg-neutral-50 dark:hover:bg-[#19231E]'
                    }`}
                  >
                    Return Live
                  </button>
                </div>
              </div>
            </section>

            {/* Input Switcher */}
            <section className="lg:col-span-2 bg-white dark:bg-[#111714] border border-neutral-200 dark:border-[#212D27] rounded-xl p-6">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <h2 className="text-base font-display font-semibold text-neutral-950 dark:text-white">
                    Input Switches
                  </h2>
                  <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
                    Cut seamlessly between live RTMP, SRT, or RIST feeds on this instance
                  </p>
                </div>
              </div>

              {loadingDetail && switches.length === 0 ? (
                <div className="mt-5 h-24 bg-neutral-100 dark:bg-[#19231E] rounded-lg animate-pulse" />
              ) : switches.length === 0 ? (
                <div className="mt-5 py-8 text-center border border-dashed border-neutral-200 dark:border-[#24302A] rounded-lg text-sm text-neutral-500 dark:text-neutral-400">
                  No switch elements reported on this instance.
                </div>
              ) : (
                <div className="mt-5 space-y-5">
                  {switches.map((sw) => {
                    const swId = sw.elementId || sw.id || '';
                    const inputs = Array.isArray(sw.inputs) && sw.inputs.length > 0
                      ? sw.inputs
                      : [
                          { index: 1, name: 'Input 1' },
                          { index: 2, name: 'Input 2' },
                          { index: 3, name: 'Input 3' },
                          { index: 4, name: 'Input 4' },
                        ];
                    return (
                      <div key={swId} className="space-y-2.5">
                        <div className="flex items-center justify-between gap-3 text-xs">
                          <span className="font-medium text-neutral-900 dark:text-white">
                            {sw.name || 'Switch Element'}
                          </span>
                          <span className="font-mono text-neutral-500 dark:text-neutral-400">
                            {swId}
                          </span>
                        </div>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                          {inputs.map((inp, idx) => {
                            const inputNumber = typeof inp.index === 'number' ? inp.index : idx + 1;
                            const isActive = sw.activeInput === inputNumber || Boolean(inp.active);
                            return (
                              <button
                                key={`${swId}-${inputNumber}`}
                                type="button"
                                disabled={localBusy === `switch-${swId}-${inputNumber}`}
                                onClick={() => handleSwitchInput(swId, inputNumber)}
                                className={`px-3 py-3 text-left rounded-lg border transition-colors ${
                                  isActive
                                    ? 'bg-[#166534] text-white border-[#166534]'
                                    : 'bg-neutral-50 dark:bg-[#0E1411] text-neutral-900 dark:text-neutral-100 border-neutral-200 dark:border-[#24302A] hover:border-[#166534]/60'
                                }`}
                              >
                                <div className={`text-xs tabular-nums ${isActive ? 'text-white/80' : 'text-neutral-500 dark:text-neutral-400'}`}>
                                  Input {inputNumber}
                                </div>
                                <div className="mt-0.5 text-sm font-medium truncate">
                                  {inp.label || inp.name || `Source ${inputNumber}`}
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>

          {/* Outputs Control */}
          <section className="bg-white dark:bg-[#111714] border border-neutral-200 dark:border-[#212D27] rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-neutral-200 dark:border-[#212D27] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <h2 className="text-base font-display font-semibold text-neutral-950 dark:text-white">
                  Outputs &amp; destinations
                </h2>
                <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
                  Toggle all outputs or individual destinations between LIVE and OFFLINE
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={Boolean(localBusy)}
                  onClick={() => handleAllOutputs('LIVE')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#166534] hover:bg-[#115216] rounded-lg transition-colors whitespace-nowrap disabled:opacity-60"
                >
                  <Play className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>All Live</span>
                </button>
                <button
                  type="button"
                  disabled={Boolean(localBusy)}
                  onClick={() => handleAllOutputs('OFFLINE')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-neutral-700 dark:text-neutral-200 bg-neutral-100 dark:bg-[#19231E] hover:bg-neutral-200 dark:hover:bg-[#23312A] rounded-lg transition-colors whitespace-nowrap disabled:opacity-60"
                >
                  <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>All Offline</span>
                </button>
              </div>
            </div>

            {outputs.length > 0 && (
              <div className="divide-y divide-neutral-100 dark:divide-[#1C2621]">
                {outputs.map((out, oIdx) => {
                  const outId = out.outputId || out.id || out.elementId || `output-${oIdx}`;
                  const outState = (out.state || out.status || out.desiredState || 'UNKNOWN').toUpperCase();
                  return (
                    <div key={outId} className="p-6 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <span className={`h-2 w-2 rounded-full ${getStatusDotClass(outState)}`} aria-hidden="true" />
                          <span className="font-medium text-sm text-neutral-950 dark:text-white truncate">
                            {out.name || `Output ${oIdx + 1}`}
                          </span>
                          <span className="font-mono text-xs text-neutral-500 dark:text-neutral-400">
                            {outId}
                          </span>
                          <span className={`text-xs font-medium ${getStatusTextClass(outState)}`}>
                            {outState}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleOutputState(outId, 'LIVE')}
                            disabled={localBusy === `out-${outId}-LIVE`}
                            className="px-3 py-1.5 text-xs font-medium text-[#166534] dark:text-[#6EE79A] bg-[#EAF3ED] dark:bg-[#16291D] hover:bg-[#D5EAD9] dark:hover:bg-[#1E3626] rounded-md transition-colors"
                          >
                            Go Live
                          </button>
                          <button
                            type="button"
                            onClick={() => handleOutputState(outId, 'OFFLINE')}
                            disabled={localBusy === `out-${outId}-OFFLINE`}
                            className="px-3 py-1.5 text-xs font-medium text-neutral-700 dark:text-neutral-300 bg-neutral-100 dark:bg-[#19231E] hover:bg-neutral-200 dark:hover:bg-[#24302A] rounded-md transition-colors"
                          >
                            Offline
                          </button>
                        </div>
                      </div>

                      {Array.isArray(out.destinations) && out.destinations.length > 0 && (
                        <div className="pl-5 pt-2 space-y-2 border-t border-neutral-100 dark:border-[#1E2924]">
                          {out.destinations.map((dest, dIdx) => {
                            const destId = dest.destinationId || dest.id || `dest-${dIdx}`;
                            const dState = (dest.state || dest.status || dest.desiredState || 'UNKNOWN').toUpperCase();
                            return (
                              <div
                                key={destId}
                                className="flex flex-wrap items-center justify-between gap-3 text-sm"
                              >
                                <div className="flex items-center gap-2.5">
                                  <span className="text-neutral-800 dark:text-neutral-200 font-medium">
                                    {dest.name || dest.platform || destId}
                                  </span>
                                  <span className="text-xs text-neutral-400">·</span>
                                  <span className={`text-xs font-medium ${getStatusTextClass(dState)}`}>
                                    {dState}
                                  </span>
                                </div>
                                <div className="flex items-center gap-2">
                                  <button
                                    type="button"
                                    onClick={() => handleDestState(outId, destId, 'LIVE')}
                                    className="text-xs font-medium text-[#166534] dark:text-[#6EE79A] hover:underline"
                                  >
                                    Live
                                  </button>
                                  <span className="text-neutral-300 dark:text-neutral-700">/</span>
                                  <button
                                    type="button"
                                    onClick={() => handleDestState(outId, destId, 'OFFLINE')}
                                    className="text-xs font-medium text-neutral-600 dark:text-neutral-400 hover:underline"
                                  >
                                    Offline
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {/* Direct Output / Destination ID Control */}
            <div className="px-6 py-5 bg-neutral-50/70 dark:bg-[#0E1411] border-t border-neutral-200 dark:border-[#212D27]">
              <div className="text-xs font-medium text-neutral-600 dark:text-neutral-300 mb-3">
                Direct output or destination toggle by ID
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <input
                  type="text"
                  value={manualOutputId}
                  onChange={(e) => setManualOutputId(e.target.value)}
                  placeholder="Output element ID"
                  className="px-3 py-2 text-sm font-mono bg-white dark:bg-[#0B0F0D] border border-neutral-300 dark:border-[#2A3831] rounded-lg text-neutral-950 dark:text-white placeholder:font-sans placeholder:text-neutral-400"
                />
                <input
                  type="text"
                  value={manualDestId}
                  onChange={(e) => setManualDestId(e.target.value)}
                  placeholder="Destination ID (optional)"
                  className="px-3 py-2 text-sm font-mono bg-white dark:bg-[#0B0F0D] border border-neutral-300 dark:border-[#2A3831] rounded-lg text-neutral-950 dark:text-white placeholder:font-sans placeholder:text-neutral-400"
                />
                <button
                  type="button"
                  onClick={() => handleManualOutputSubmit('LIVE')}
                  className="px-3 py-2 text-xs font-semibold text-white bg-[#166534] hover:bg-[#115216] rounded-lg transition-colors whitespace-nowrap"
                >
                  Set Live
                </button>
                <button
                  type="button"
                  onClick={() => handleManualOutputSubmit('OFFLINE')}
                  className="px-3 py-2 text-xs font-medium text-neutral-700 dark:text-neutral-200 bg-white dark:bg-[#151D19] border border-neutral-300 dark:border-[#2A3831] hover:bg-neutral-100 dark:hover:bg-[#1D2822] rounded-lg transition-colors whitespace-nowrap"
                >
                  Set Offline
                </button>
              </div>
            </div>
          </section>

          {/* Runtime Element Actions */}
          <section className="bg-white dark:bg-[#111714] border border-neutral-200 dark:border-[#212D27] rounded-xl p-6">
            <div className="flex items-center gap-2">
              <Zap className="h-4 w-4 text-[#166534] dark:text-[#4ADE80]" aria-hidden="true" />
              <h2 className="text-base font-display font-semibold text-neutral-950 dark:text-white">
                Runtime element actions
              </h2>
            </div>
            <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
              Send asynchronous control actions to overlays, pull inputs, or video players (HTTP 202 Accepted)
            </p>

            <form onSubmit={handleTriggerAction} className="mt-5 grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
              <div className="md:col-span-4">
                <label
                  htmlFor="action-element-id"
                  className="block text-xs font-medium text-neutral-700 dark:text-neutral-300 mb-1.5"
                >
                  Element ID
                </label>
                <input
                  id="action-element-id"
                  type="text"
                  value={elementId}
                  onChange={(e) => setElementId(e.target.value)}
                  placeholder="e.g. overlay_main"
                  className="w-full px-3 py-2 text-sm font-mono bg-white dark:bg-[#0B0F0D] border border-neutral-300 dark:border-[#2A3831] rounded-lg text-neutral-950 dark:text-white placeholder:font-sans placeholder:text-neutral-400"
                />
              </div>

              <div className="md:col-span-3">
                <label
                  htmlFor="action-type"
                  className="block text-xs font-medium text-neutral-700 dark:text-neutral-300 mb-1.5"
                >
                  Action
                </label>
                <select
                  id="action-type"
                  value={actionType}
                  onChange={(e) => setActionType(e.target.value as StreamActionType)}
                  className="w-full px-3 py-2 text-sm bg-white dark:bg-[#0B0F0D] border border-neutral-300 dark:border-[#2A3831] rounded-lg text-neutral-950 dark:text-white"
                >
                  {RUNTIME_ACTIONS.map((a) => (
                    <option key={a.value} value={a.value}>
                      {a.label} ({a.hint})
                    </option>
                  ))}
                </select>
              </div>

              <div className="md:col-span-3">
                <label
                  htmlFor="action-params"
                  className="block text-xs font-medium text-neutral-700 dark:text-neutral-300 mb-1.5"
                >
                  Params (JSON)
                </label>
                <input
                  id="action-params"
                  type="text"
                  value={paramsJson}
                  onChange={(e) => setParamsJson(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono bg-white dark:bg-[#0B0F0D] border border-neutral-300 dark:border-[#2A3831] rounded-lg text-neutral-950 dark:text-white"
                />
              </div>

              <div className="md:col-span-2">
                <button
                  type="submit"
                  disabled={localBusy === 'action'}
                  className="w-full px-4 py-2 text-sm font-semibold text-white bg-[#166534] hover:bg-[#115216] rounded-lg transition-colors whitespace-nowrap disabled:opacity-60"
                >
                  {localBusy === 'action' ? 'Sending…' : 'Run action'}
                </button>
              </div>
            </form>
          </section>
        </>
      )}

      <ConfirmDialog
        open={confirmStop}
        title="Stop this running instance?"
        description="Stopping disconnects active output streams immediately and ends billing for this instance."
        confirmLabel="Stop instance"
        destructive
        loading={busyKey === `stop-${activeId}`}
        onCancel={() => setConfirmStop(false)}
        onConfirm={() => {
          setConfirmStop(false);
          onStopInstance(activeId);
        }}
      />
    </div>
  );
}
