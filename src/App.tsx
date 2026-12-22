import { useCallback, useEffect, useState } from 'react';
import { X } from 'lucide-react';
import type {
  AuthSession,
  AuthStatus,
  CreditsResponse,
  GoStatusResponse,
  InstanceRequestStatus,
  NavPage,
  StreamrunConfiguration,
  StreamrunDestination,
  StreamrunInstance,
  StreamrunPlatform,
} from '../shared/types';
import { api, ApiError, setAuthToken, setUnauthorizedHandler } from './lib/api';
import { getInstanceId } from './lib/format';
import { ConfigurationsPage } from './components/ConfigurationsPage';
import { DashboardLayout } from './components/DashboardLayout';
import { DeploymentPage } from './components/DeploymentPage';
import { DestinationsPage } from './components/DestinationsPage';
import { LiveControlPage } from './components/LiveControlPage';
import { LoginView } from './components/LoginView';
import { OverviewPage } from './components/OverviewPage';

interface ToastMessage {
  id: number;
  tone: 'success' | 'error' | 'info';
  text: string;
}

export default function App() {
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem('pwx_theme') === 'dark';
    } catch {
      return false;
    }
  });

  const [authStatus, setAuthStatus] = useState<AuthStatus | null>(null);
  const [bootError, setBootError] = useState<string | null>(null);
  const [session, setSession] = useState<AuthSession | null>(null);
  const [activePage, setActivePage] = useState<NavPage>('overview');

  const [loadingData, setLoadingData] = useState(false);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [credits, setCredits] = useState<CreditsResponse | null>(null);
  const [goStatus, setGoStatus] = useState<GoStatusResponse | null>(null);
  const [instances, setInstances] = useState<StreamrunInstance[]>([]);
  const [configurations, setConfigurations] = useState<StreamrunConfiguration[]>([]);
  const [destinations, setDestinations] = useState<StreamrunDestination[]>([]);
  const [platforms, setPlatforms] = useState<StreamrunPlatform[]>([]);
  const [selectedInstanceId, setSelectedInstanceId] = useState<string>('');
  const [activeRequests, setActiveRequests] = useState<InstanceRequestStatus[]>([]);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem('pwx_theme', darkMode ? 'dark' : 'light');
    } catch {
      // ignore storage errors
    }
  }, [darkMode]);

  const notify = useCallback((tone: ToastMessage['tone'], text: string) => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    setToasts((prev) => [...prev.slice(-3), { id, tone, text }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 5000);
  }, []);

  const handleLogout = useCallback(async () => {
    try {
      if (session) {
        await api.logout();
      }
    } catch {
      // clear local session regardless
    }
    setAuthToken(null);
    setSession(null);
    setCredits(null);
    setGoStatus(null);
    setInstances([]);
    setConfigurations([]);
    setDestinations([]);
    setPlatforms([]);
    setSelectedInstanceId('');
    setActiveRequests([]);
    setActivePage('overview');
    try {
      const status = await api.getAuthStatus();
      setAuthStatus(status);
    } catch {
      // keep existing status
    }
  }, [session]);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      setAuthToken(null);
      setSession(null);
      notify('error', 'Your session expired. Please sign in again.');
    });
    return () => setUnauthorizedHandler(null);
  }, [notify]);

  // Initial auth status check
  useEffect(() => {
    let active = true;
    api
      .getAuthStatus()
      .then((status) => {
        if (active) setAuthStatus(status);
      })
      .catch((err) => {
        if (active) {
          setBootError(err instanceof Error ? err.message : 'Unable to reach backend API.');
        }
      });
    return () => {
      active = false;
    };
  }, []);

  const refreshDashboard = useCallback(async () => {
    if (!session) return;
    setLoadingData(true);
    try {
      const status = await api.getSettingsStatus();
      setAuthStatus(status);
      if (!status.streamrunConfigured) {
        setCredits(null);
        setGoStatus(null);
        setInstances([]);
        setConfigurations([]);
        setDestinations([]);
        setPlatforms([]);
        return;
      }

      const [creditsRes, goRes, instRes, cfgRes, destRes, platRes] = await Promise.allSettled([
        api.getCredits(),
        api.getGoStatus(),
        api.listInstances(),
        api.listConfigurations(),
        api.listDestinations(),
        api.listPlatforms(),
      ]);

      if (creditsRes.status === 'fulfilled') setCredits(creditsRes.value);
      if (goRes.status === 'fulfilled') setGoStatus(goRes.value);
      if (instRes.status === 'fulfilled') {
        setInstances(instRes.value);
        setSelectedInstanceId((prev) => {
          if (prev && instRes.value.some((i) => getInstanceId(i) === prev)) return prev;
          if (goRes.status === 'fulfilled' && goRes.value?.instanceId) return goRes.value.instanceId;
          return instRes.value[0] ? getInstanceId(instRes.value[0]) : '';
        });
      }
      if (cfgRes.status === 'fulfilled') setConfigurations(cfgRes.value);
      if (destRes.status === 'fulfilled') setDestinations(destRes.value);
      if (platRes.status === 'fulfilled') setPlatforms(platRes.value);

      const firstError = [creditsRes, goRes, instRes, cfgRes].find(
        (r): r is PromiseRejectedResult => r.status === 'rejected'
      );
      if (firstError) {
        const msg =
          firstError.reason instanceof ApiError
            ? firstError.reason.message
            : 'Some Streamrun data could not be loaded.';
        notify('error', msg);
      }
    } catch (err) {
      if (err instanceof ApiError && err.status !== 401) {
        notify('error', err.message);
      }
    } finally {
      setLoadingData(false);
    }
  }, [session, notify]);

  useEffect(() => {
    if (session) {
      refreshDashboard();
    }
  }, [session, refreshDashboard]);

  // Poll queued instance requests until RUNNING or FAILED
  useEffect(() => {
    const pending = activeRequests.filter((r) => {
      const s = (r.status || r.state || 'QUEUED').toUpperCase();
      return Boolean(r.requestId) && (s === 'QUEUED' || s === 'STARTING' || s === 'PENDING');
    });
    if (pending.length === 0 || !session) return;

    const timer = setInterval(async () => {
      const updates = await Promise.allSettled(
        pending.map((r) => api.getInstanceRequest(r.requestId!))
      );
      let becameRunning = false;
      setActiveRequests((prev) =>
        prev.map((item) => {
          const idx = pending.findIndex((p) => p.requestId === item.requestId);
          if (idx === -1) return item;
          const res = updates[idx];
          if (res.status !== 'fulfilled') return item;
          const nextState = (res.value.status || res.value.state || '').toUpperCase();
          if (nextState === 'RUNNING') becameRunning = true;
          return { ...item, ...res.value, requestId: item.requestId };
        })
      );
      if (becameRunning) {
        notify('success', 'Launched Streamrun instance is now running.');
        refreshDashboard();
      }
    }, 3500);

    return () => clearInterval(timer);
  }, [activeRequests, session, notify, refreshDashboard]);

  const handleAuthenticated = (nextSession: AuthSession, updatedStatus?: AuthStatus) => {
    setAuthToken(nextSession.token);
    setSession(nextSession);
    if (updatedStatus) {
      setAuthStatus(updatedStatus);
    }
    notify('success', `Signed in as ${nextSession.email}.`);
  };

  const handleStartGo = async () => {
    setBusyKey('go-start');
    try {
      await api.startGo();
      notify('success', 'Streamrun Go start requested.');
      await refreshDashboard();
    } catch (err) {
      notify('error', err instanceof ApiError ? err.message : 'Unable to start Streamrun Go.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleStopGo = async () => {
    setBusyKey('go-stop');
    try {
      await api.stopGo();
      notify('success', 'Streamrun Go stopped.');
      await refreshDashboard();
    } catch (err) {
      notify('error', err instanceof ApiError ? err.message : 'Unable to stop Streamrun Go.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleLaunchConfig = async (configId: string, autoStop: boolean | undefined) => {
    setBusyKey(`launch-${configId}`);
    try {
      const res = await api.launchConfiguration(
        configId,
        typeof autoStop === 'boolean' ? { autoStop } : {}
      );
      if (res.requestId) {
        setActiveRequests((prev) => [
          {
            requestId: res.requestId!,
            status: 'QUEUED',
            location: res.location,
          },
          ...prev.slice(0, 4),
        ]);
        notify('info', `Launch queued (request ${res.requestId}). Tracking startup…`);
        setActivePage('control');
      } else {
        notify('success', 'Configuration launch requested.');
      }
      await refreshDashboard();
    } catch (err) {
      notify('error', err instanceof ApiError ? err.message : 'Failed to launch configuration.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleStopInstance = async (instanceId: string) => {
    setBusyKey(`stop-${instanceId}`);
    try {
      await api.stopInstance(instanceId);
      notify('success', `Stopped instance ${instanceId}.`);
      await refreshDashboard();
    } catch (err) {
      notify('error', err instanceof ApiError ? err.message : 'Failed to stop instance.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleStopAllInstances = async () => {
    setBusyKey('stop-all');
    try {
      await api.stopAllInstances();
      notify('success', 'All running instances stopped.');
      await refreshDashboard();
    } catch (err) {
      notify('error', err instanceof ApiError ? err.message : 'Failed to stop all instances.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleRestartInstance = async (instanceId: string) => {
    setBusyKey(`restart-${instanceId}`);
    try {
      await api.restartInstance(instanceId);
      notify('success', `Restart requested for instance ${instanceId}.`);
      await refreshDashboard();
    } catch (err) {
      notify('error', err instanceof ApiError ? err.message : 'Failed to restart instance.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleOpenControl = (instanceId?: string) => {
    if (instanceId) setSelectedInstanceId(instanceId);
    setActivePage('control');
  };

  if (bootError) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6 bg-[#F6F8F7] dark:bg-[#0B0F0D]">
        <div className="max-w-md w-full bg-white dark:bg-[#111714] border border-neutral-200 dark:border-[#212D27] rounded-xl p-6 text-center">
          <h1 className="text-lg font-display font-semibold text-neutral-950 dark:text-white">
            Service unavailable
          </h1>
          <p className="mt-2 text-sm text-neutral-600 dark:text-neutral-400">{bootError}</p>
        </div>
      </div>
    );
  }

  if (!authStatus) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F6F8F7] dark:bg-[#0B0F0D]">
        <div className="text-sm text-neutral-500 dark:text-neutral-400">Loading controller…</div>
      </div>
    );
  }

  if (!session) {
    return (
      <LoginView
        authStatus={authStatus}
        darkMode={darkMode}
        onToggleDarkMode={() => setDarkMode((d) => !d)}
        onAuthenticated={handleAuthenticated}
      />
    );
  }

  return (
    <>
      <DashboardLayout
        activePage={activePage}
        onNavigate={setActivePage}
        userEmail={session.email}
        darkMode={darkMode}
        onToggleDarkMode={() => setDarkMode((d) => !d)}
        onRefresh={refreshDashboard}
        refreshing={loadingData}
        onLogout={handleLogout}
        streamrunConfigured={authStatus.streamrunConfigured}
      >
        {activePage === 'overview' && (
          <OverviewPage
            streamrunConfigured={authStatus.streamrunConfigured}
            loading={loadingData}
            credits={credits}
            goStatus={goStatus}
            instances={instances}
            configurations={configurations}
            busyKey={busyKey}
            onStartGo={handleStartGo}
            onStopGo={handleStopGo}
            onStopInstance={handleStopInstance}
            onStopAllInstances={handleStopAllInstances}
            onRestartInstance={handleRestartInstance}
            onLaunchConfig={handleLaunchConfig}
            onOpenControl={handleOpenControl}
            onNavigate={setActivePage}
          />
        )}

        {activePage === 'control' && (
          <LiveControlPage
            instances={instances}
            selectedInstanceId={selectedInstanceId}
            onSelectInstance={setSelectedInstanceId}
            activeRequests={activeRequests}
            onRefreshGlobal={refreshDashboard}
            onNotify={notify}
            onStopInstance={handleStopInstance}
            onRestartInstance={handleRestartInstance}
            busyKey={busyKey}
          />
        )}

        {activePage === 'configurations' && (
          <ConfigurationsPage
            streamrunConfigured={authStatus.streamrunConfigured}
            loading={loadingData}
            configurations={configurations}
            busyKey={busyKey}
            onLaunchConfig={handleLaunchConfig}
            onOpenControl={(id) => handleOpenControl(id)}
            onNotify={notify}
          />
        )}

        {activePage === 'destinations' && (
          <DestinationsPage
            streamrunConfigured={authStatus.streamrunConfigured}
            loading={loadingData}
            destinations={destinations}
            platforms={platforms}
            onRefresh={refreshDashboard}
            onNotify={notify}
          />
        )}

        {activePage === 'deployment' && (
          <DeploymentPage
            authStatus={authStatus}
            onStatusChange={setAuthStatus}
            onNotify={notify}
            onRefreshData={refreshDashboard}
          />
        )}
      </DashboardLayout>

      {/* Toast stack */}
      {toasts.length > 0 && (
        <div
          className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 max-w-sm w-full pointer-events-none px-4 sm:px-0"
          aria-live="polite"
        >
          {toasts.map((toast) => (
            <div
              key={toast.id}
              className={`pointer-events-auto flex items-start justify-between gap-3 px-4 py-3 text-sm rounded-xl border shadow-lg ${
                toast.tone === 'error'
                  ? 'bg-[#FEF2F2] text-[#991B1B] border-[#FECACA] dark:bg-[#2B1414] dark:text-[#FCA5A5] dark:border-[#5C2424]'
                  : toast.tone === 'success'
                  ? 'bg-[#F0FDF4] text-[#14532D] border-[#BBF7D0] dark:bg-[#102618] dark:text-[#86EFAC] dark:border-[#1E4A2E]'
                  : 'bg-white text-neutral-900 border-neutral-200 dark:bg-[#151D19] dark:text-neutral-100 dark:border-[#26332C]'
              }`}
            >
              <span className="leading-snug">{toast.text}</span>
              <button
                type="button"
                aria-label="Dismiss notification"
                onClick={() => setToasts((prev) => prev.filter((t) => t.id !== toast.id))}
                className="shrink-0 opacity-70 hover:opacity-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>
      )}
    </>
  );
}
