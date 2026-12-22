export interface AuthStatus {
  configured: boolean;
  requiresSetup: boolean;
  defaultEmailHint: string | null;
  streamrunConfigured: boolean;
  streamrunSource: 'env' | 'session' | 'none';
  streamrunKeySuffix: string | null;
  runtime: 'cloudflare' | 'node';
}

export interface AuthSession {
  token: string;
  email: string;
  expiresAt: number;
}

export interface CreditsResponse {
  creditsRemainingCents?: number;
  runningStreamsCostCents?: number;
  runningStreamsCount?: number;
  creditsRemainingRealtimeCents?: number;
  [key: string]: unknown;
}

export interface GoStatusResponse {
  available?: boolean;
  running?: boolean;
  instanceId?: string | null;
  [key: string]: unknown;
}

export interface StreamrunConfiguration {
  id: string;
  name?: string;
  title?: string;
  description?: string;
  status?: string;
  autoStop?: boolean;
  createdAt?: string;
  updatedAt?: string;
  [key: string]: unknown;
}

export interface StreamrunOutputDestination {
  id?: string;
  destinationId?: string;
  name?: string;
  platform?: string;
  status?: string;
  state?: string;
  desiredState?: string;
  [key: string]: unknown;
}

export interface StreamrunOutput {
  id?: string;
  outputId?: string;
  elementId?: string;
  name?: string;
  status?: string;
  state?: string;
  desiredState?: string;
  destinations?: StreamrunOutputDestination[];
  [key: string]: unknown;
}

export interface StreamrunInstance {
  id: string;
  instanceId?: string;
  configurationId?: string;
  configurationName?: string;
  name?: string;
  status?: string;
  state?: string;
  autoStop?: boolean;
  startedAt?: string;
  createdAt?: string;
  isGo?: boolean;
  outputs?: StreamrunOutput[];
  [key: string]: unknown;
}

export interface SwitchInput {
  index?: number;
  id?: string;
  name?: string;
  label?: string;
  connected?: boolean;
  active?: boolean;
  [key: string]: unknown;
}

export interface StreamrunSwitch {
  id?: string;
  elementId?: string;
  name?: string;
  activeInput?: number;
  inputs?: SwitchInput[];
  [key: string]: unknown;
}

export interface BrbResponse {
  active?: boolean;
  enabled?: boolean;
  brb?: boolean;
  [key: string]: unknown;
}

export interface StreamrunDestination {
  id: string;
  name?: string;
  platform?: string;
  rtmpUrl?: string;
  url?: string;
  ingestUrl?: string;
  streamKey?: string;
  streamKey2?: string;
  enabled?: boolean;
  createdAt?: string;
  updatedAt?: string;
  [key: string]: unknown;
}

export interface StreamrunPlatformObject {
  id?: string;
  platform?: string;
  key?: string;
  slug?: string;
  name?: string;
  label?: string;
  requiresUrl?: boolean;
  requiresStreamKey2?: boolean;
  url?: string;
  defaultUrl?: string;
  ingestUrl?: string;
  rtmpUrl?: string;
  [key: string]: unknown;
}

export type StreamrunPlatform = string | StreamrunPlatformObject;

export interface InstanceRequestStatus {
  id?: string;
  requestId?: string;
  status?: string;
  state?: string;
  instanceId?: string;
  error?: string;
  location?: string | null;
  [key: string]: unknown;
}

export interface LaunchResponse {
  requestId?: string | null;
  location?: string | null;
  data?: unknown;
}

export type StreamActionType =
  | 'RELOAD_OVERLAY'
  | 'START_PULL'
  | 'STOP_PULL'
  | 'PLAY'
  | 'PAUSE'
  | 'STOP'
  | 'RESTART';

export type NavPage =
  | 'overview'
  | 'control'
  | 'configurations'
  | 'destinations'
  | 'deployment';
