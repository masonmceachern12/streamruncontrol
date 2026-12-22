import type { StreamrunConfiguration, StreamrunInstance } from '../../shared/types';

export function formatCents(cents: number | undefined | null): string {
  if (typeof cents !== 'number' || !Number.isFinite(cents)) return '—';
  const dollars = cents / 100;
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(dollars);
}

export function formatDateTime(value: string | undefined | null): string {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat('en-GB', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function getConfigName(config: StreamrunConfiguration): string {
  return config.name || config.title || `Configuration ${config.id.slice(0, 8)}`;
}

export function getInstanceId(instance: StreamrunInstance): string {
  return instance.id || instance.instanceId || '';
}

export function getInstanceName(instance: StreamrunInstance): string {
  return (
    instance.name ||
    instance.configurationName ||
    (instance.isGo ? 'Streamrun Go' : `Instance ${getInstanceId(instance).slice(0, 8)}`)
  );
}

export function getInstanceStatus(instance: StreamrunInstance): string {
  return (instance.status || instance.state || 'RUNNING').toUpperCase();
}

export function getStatusDotClass(status: string | undefined): string {
  const s = (status || '').toUpperCase();
  if (s === 'LIVE' || s === 'RUNNING' || s === 'ACTIVE' || s === 'ONLINE') {
    return 'bg-[#16A34A]';
  }
  if (s === 'QUEUED' || s === 'STARTING' || s === 'PENDING' || s === 'BRB' || s === 'RESTARTING') {
    return 'bg-[#D97706]';
  }
  if (s === 'ERROR' || s === 'FAILED') {
    return 'bg-[#DC2626]';
  }
  return 'bg-neutral-400 dark:bg-neutral-500';
}

export function getStatusTextClass(status: string | undefined): string {
  const s = (status || '').toUpperCase();
  if (s === 'LIVE' || s === 'RUNNING' || s === 'ACTIVE' || s === 'ONLINE') {
    return 'text-[#166534] dark:text-[#4ADE80]';
  }
  if (s === 'QUEUED' || s === 'STARTING' || s === 'PENDING' || s === 'BRB' || s === 'RESTARTING') {
    return 'text-[#B45309] dark:text-[#FBBF24]';
  }
  if (s === 'ERROR' || s === 'FAILED') {
    return 'text-[#B91C1C] dark:text-[#F87171]';
  }
  return 'text-neutral-600 dark:text-neutral-400';
}
