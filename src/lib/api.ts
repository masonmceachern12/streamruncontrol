import type {
  AuthSession,
  AuthStatus,
  BrbResponse,
  CreditsResponse,
  GoStatusResponse,
  InstanceRequestStatus,
  LaunchResponse,
  StreamActionType,
  StreamrunConfiguration,
  StreamrunDestination,
  StreamrunInstance,
  StreamrunPlatform,
  StreamrunSwitch,
} from '../../shared/types';

// Keep the session token strictly in memory (never localStorage or sessionStorage).
let authToken: string | null = null;
let onUnauthorizedCallback: (() => void) | null = null;

export function setAuthToken(token: string | null): void {
  authToken = token;
}

export function getAuthToken(): string | null {
  return authToken;
}

export function setUnauthorizedHandler(handler: (() => void) | null): void {
  onUnauthorizedCallback = handler;
}

export class ApiError extends Error {
  status: number;
  code?: string;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers);
  if (!headers.has('Accept')) headers.set('Accept', 'application/json');
  if (options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (authToken) {
    headers.set('Authorization', `Bearer ${authToken}`);
  }

  const response = await fetch(path, {
    ...options,
    headers,
  });

  const text = await response.text();
  let data: unknown = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = { message: text };
    }
  }

  if (!response.ok) {
    if (response.status === 401 && authToken && !path.startsWith('/api/auth/login')) {
      onUnauthorizedCallback?.();
    }
    const errObj = data && typeof data === 'object' ? (data as Record<string, unknown>) : {};
    const message =
      (typeof errObj.error === 'string' && errObj.error) ||
      (typeof errObj.message === 'string' && errObj.message) ||
      `Request failed (${response.status})`;
    const code = typeof errObj.code === 'string' ? errObj.code : undefined;
    throw new ApiError(message, response.status, code);
  }

  return data as T;
}

function unwrapArray<T>(raw: unknown, keys: string[]): T[] {
  if (Array.isArray(raw)) return raw as T[];
  if (raw && typeof raw === 'object') {
    const record = raw as Record<string, unknown>;
    for (const key of keys) {
      if (Array.isArray(record[key])) {
        return record[key] as T[];
      }
    }
  }
  return [];
}

export const api = {
  // Auth
  getAuthStatus: () => request<AuthStatus>('/api/auth/status'),
  setupAdmin: (payload: { email: string; password: string; streamrunApiKey?: string }) =>
    request<AuthSession & { status: AuthStatus }>('/api/auth/setup', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  login: (payload: { email: string; password: string }) =>
    request<AuthSession>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  logout: () =>
    request<{ ok: boolean }>('/api/auth/logout', {
      method: 'POST',
    }),
  me: () => request<{ email: string; expiresAt: number; status: AuthStatus }>('/api/auth/me'),

  // Settings
  getSettingsStatus: () => request<AuthStatus>('/api/settings/status'),
  setSessionStreamrunKey: (apiKey: string) =>
    request<AuthStatus>('/api/settings/streamrun-key', {
      method: 'POST',
      body: JSON.stringify({ apiKey }),
    }),

  // Credits
  getCredits: () => request<CreditsResponse>('/api/streamrun/credits'),

  // Streamrun Go
  getGoStatus: () => request<GoStatusResponse>('/api/streamrun/go'),
  startGo: () => request<unknown>('/api/streamrun/go/start', { method: 'POST' }),
  stopGo: () => request<unknown>('/api/streamrun/go/stop', { method: 'POST' }),

  // Configurations
  listConfigurations: async (): Promise<StreamrunConfiguration[]> => {
    const raw = await request<unknown>('/api/streamrun/configurations');
    return unwrapArray<StreamrunConfiguration>(raw, ['configurations', 'items', 'data']);
  },
  listConfigurationInstances: async (configId: string): Promise<StreamrunInstance[]> => {
    const raw = await request<unknown>(`/api/streamrun/configurations/${encodeURIComponent(configId)}/instances`);
    return unwrapArray<StreamrunInstance>(raw, ['instances', 'items', 'data']);
  },
  launchConfiguration: (configId: string, options: { autoStop?: boolean; count?: number }) =>
    request<LaunchResponse>(`/api/streamrun/configurations/${encodeURIComponent(configId)}/instances`, {
      method: 'POST',
      body: JSON.stringify(options),
    }),
  getInstanceRequest: (requestId: string) =>
    request<InstanceRequestStatus>(`/api/streamrun/instance-requests/${encodeURIComponent(requestId)}`),

  // Instances
  listInstances: async (): Promise<StreamrunInstance[]> => {
    const raw = await request<unknown>('/api/streamrun/instances');
    return unwrapArray<StreamrunInstance>(raw, ['instances', 'items', 'data']);
  },
  getInstance: (instanceId: string) =>
    request<StreamrunInstance>(`/api/streamrun/instances/${encodeURIComponent(instanceId)}`),
  stopInstance: (instanceId: string) =>
    request<unknown>(`/api/streamrun/instances/${encodeURIComponent(instanceId)}`, {
      method: 'DELETE',
    }),
  stopAllInstances: () =>
    request<unknown>('/api/streamrun/instances', {
      method: 'DELETE',
    }),
  restartInstance: (instanceId: string) =>
    request<unknown>(`/api/streamrun/instances/${encodeURIComponent(instanceId)}/restart`, {
      method: 'POST',
    }),

  // Switches & BRB
  getSwitches: async (instanceId: string): Promise<StreamrunSwitch[]> => {
    const raw = await request<unknown>(`/api/streamrun/instances/${encodeURIComponent(instanceId)}/switches`);
    return unwrapArray<StreamrunSwitch>(raw, ['switches', 'items', 'data']);
  },
  setSwitchInput: (instanceId: string, elementId: string, activeInput: number) =>
    request<unknown>(
      `/api/streamrun/instances/${encodeURIComponent(instanceId)}/switches/${encodeURIComponent(elementId)}`,
      {
        method: 'PUT',
        body: JSON.stringify({ activeInput }),
      }
    ),
  getBrb: (instanceId: string) =>
    request<BrbResponse>(`/api/streamrun/instances/${encodeURIComponent(instanceId)}/brb`),
  setBrb: (instanceId: string, active: boolean) =>
    request<BrbResponse>(`/api/streamrun/instances/${encodeURIComponent(instanceId)}/brb`, {
      method: 'PUT',
      body: JSON.stringify({ active }),
    }),

  // Outputs
  setAllOutputsState: (instanceId: string, desiredState: 'LIVE' | 'OFFLINE') =>
    request<unknown>(`/api/streamrun/instances/${encodeURIComponent(instanceId)}/outputs`, {
      method: 'PATCH',
      body: JSON.stringify({ desiredState }),
    }),
  setOutputState: (instanceId: string, outputId: string, desiredState: 'LIVE' | 'OFFLINE') =>
    request<unknown>(
      `/api/streamrun/instances/${encodeURIComponent(instanceId)}/outputs/${encodeURIComponent(outputId)}`,
      {
        method: 'PATCH',
        body: JSON.stringify({ desiredState }),
      }
    ),
  setOutputDestinationState: (
    instanceId: string,
    outputId: string,
    destinationId: string,
    desiredState: 'LIVE' | 'OFFLINE'
  ) =>
    request<unknown>(
      `/api/streamrun/instances/${encodeURIComponent(instanceId)}/outputs/${encodeURIComponent(outputId)}/destinations/${encodeURIComponent(destinationId)}`,
      {
        method: 'PATCH',
        body: JSON.stringify({ desiredState }),
      }
    ),

  // Runtime Actions
  triggerAction: (
    instanceId: string,
    payload: { elementId: string; action: StreamActionType; params?: Record<string, unknown> }
  ) =>
    request<unknown>(`/api/streamrun/instances/${encodeURIComponent(instanceId)}/actions`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  // Destinations
  listDestinations: async (): Promise<StreamrunDestination[]> => {
    const raw = await request<unknown>('/api/streamrun/destinations');
    return unwrapArray<StreamrunDestination>(raw, ['destinations', 'items', 'data']);
  },
  listPlatforms: async (): Promise<StreamrunPlatform[]> => {
    const raw = await request<unknown>('/api/streamrun/destinations/platforms');
    return unwrapArray<StreamrunPlatform>(raw, ['platforms', 'items', 'data']);
  },
  createDestination: (payload: Record<string, unknown>) =>
    request<StreamrunDestination>('/api/streamrun/destinations', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateDestination: (destinationId: string, payload: Record<string, unknown>) =>
    request<StreamrunDestination>(`/api/streamrun/destinations/${encodeURIComponent(destinationId)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  deleteDestination: (destinationId: string) =>
    request<unknown>(`/api/streamrun/destinations/${encodeURIComponent(destinationId)}`, {
      method: 'DELETE',
    }),
};
