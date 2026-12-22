import { type FormEvent, useState } from 'react';
import { Plus, Trash2, Edit3, X } from 'lucide-react';
import type { StreamrunDestination, StreamrunPlatform } from '../../shared/types';
import { api, ApiError } from '../lib/api';
import { ConfirmDialog } from './ConfirmDialog';

interface DestinationsPageProps {
  streamrunConfigured: boolean;
  loading: boolean;
  destinations: StreamrunDestination[];
  platforms: StreamrunPlatform[];
  onRefresh: () => Promise<void>;
  onNotify: (tone: 'success' | 'error' | 'info', message: string) => void;
}

export function DestinationsPage({
  streamrunConfigured,
  loading,
  destinations,
  platforms,
  onRefresh,
  onNotify,
}: DestinationsPageProps) {
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<StreamrunDestination | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<StreamrunDestination | null>(null);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const [name, setName] = useState('');
  const [platform, setPlatform] = useState('');
  const [rtmpUrl, setRtmpUrl] = useState('');
  const [streamKey, setStreamKey] = useState('');

  const openCreate = () => {
    setEditing(null);
    setName('');
    setPlatform('');
    setRtmpUrl('');
    setStreamKey('');
    setModalOpen(true);
  };

  const openEdit = (dest: StreamrunDestination) => {
    setEditing(dest);
    setName(dest.name || '');
    setPlatform(dest.platform || '');
    setRtmpUrl(dest.rtmpUrl || dest.ingestUrl || dest.url || '');
    setStreamKey('');
    setModalOpen(true);
  };

  const handlePlatformSelect = (value: string) => {
    setPlatform(value);
    const matched = platforms.find((p) => (p.slug || p.key || p.id || p.name) === value);
    if (matched && !rtmpUrl) {
      setRtmpUrl(matched.ingestUrl || matched.rtmpUrl || '');
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      onNotify('error', 'Destination name is required.');
      return;
    }

    const payload: Record<string, unknown> = {
      name: name.trim(),
    };
    if (platform.trim()) payload.platform = platform.trim();
    if (rtmpUrl.trim()) {
      payload.url = rtmpUrl.trim();
      payload.rtmpUrl = rtmpUrl.trim();
    }
    if (streamKey.trim()) {
      payload.streamKey = streamKey.trim();
    }

    setSaving(true);
    try {
      if (editing) {
        await api.updateDestination(editing.id, payload);
        onNotify('success', `Updated destination "${name.trim()}".`);
      } else {
        await api.createDestination(payload);
        onNotify('success', `Added destination "${name.trim()}".`);
      }
      setModalOpen(false);
      await onRefresh();
    } catch (err) {
      onNotify('error', err instanceof ApiError ? err.message : 'Unable to save destination.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.deleteDestination(deleteTarget.id);
      onNotify('success', `Deleted destination "${deleteTarget.name || deleteTarget.id}".`);
      setDeleteTarget(null);
      await onRefresh();
    } catch (err) {
      onNotify('error', err instanceof ApiError ? err.message : 'Unable to delete destination.');
    } finally {
      setDeleting(false);
    }
  };

  if (!streamrunConfigured) {
    return (
      <div className="bg-white dark:bg-[#111714] border border-neutral-200 dark:border-[#212D27] rounded-xl p-8 text-sm text-neutral-600 dark:text-neutral-300">
        Connect your Streamrun API key in Cloudflare &amp; Settings to manage streaming destinations.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-sm text-neutral-600 dark:text-neutral-400">
            Manage Twitch, YouTube, Kick, and custom RTMP/SRT targets attached to your Streamrun account.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-[#166534] hover:bg-[#115216] rounded-lg transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>Add destination</span>
        </button>
      </div>

      {/* Destinations Table */}
      <div className="bg-white dark:bg-[#111714] border border-neutral-200 dark:border-[#212D27] rounded-xl overflow-hidden">
        {loading && destinations.length === 0 ? (
          <div className="p-6 space-y-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-11 bg-neutral-100 dark:bg-[#19231E] rounded-lg animate-pulse" />
            ))}
          </div>
        ) : destinations.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <p className="text-sm font-medium text-neutral-900 dark:text-white">
              No destinations configured
            </p>
            <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
              Add a streaming platform or custom RTMP target to get started.
            </p>
            <button
              type="button"
              onClick={openCreate}
              className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#166534] hover:bg-[#115216] rounded-lg"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Add first destination</span>
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-neutral-200 dark:border-[#212D27] text-xs font-medium text-neutral-500 dark:text-neutral-400">
                  <th className="py-3 px-6">Name</th>
                  <th className="py-3 px-4">Platform</th>
                  <th className="py-3 px-4">Ingest URL</th>
                  <th className="py-3 px-4">ID</th>
                  <th className="py-3 px-6 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-100 dark:divide-[#1C2621] text-sm">
                {destinations.map((dest) => (
                  <tr
                    key={dest.id}
                    className="hover:bg-neutral-50/80 dark:hover:bg-[#151E19] transition-colors"
                  >
                    <td className="py-3.5 px-6 font-medium text-neutral-950 dark:text-white whitespace-nowrap">
                      {dest.name || 'Untitled destination'}
                    </td>
                    <td className="py-3.5 px-4 text-xs text-neutral-600 dark:text-neutral-300 whitespace-nowrap">
                      {dest.platform || 'Custom'}
                    </td>
                    <td className="py-3.5 px-4 font-mono text-xs text-neutral-600 dark:text-neutral-400 truncate max-w-xs">
                      {dest.rtmpUrl || dest.ingestUrl || dest.url || '—'}
                    </td>
                    <td className="py-3.5 px-4 font-mono text-xs text-neutral-500 dark:text-neutral-400 whitespace-nowrap">
                      {dest.id}
                    </td>
                    <td className="py-3.5 px-6 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => openEdit(dest)}
                          aria-label={`Edit ${dest.name || dest.id}`}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-neutral-700 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-[#1E2924] rounded-md"
                        >
                          <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(dest)}
                          aria-label={`Delete ${dest.name || dest.id}`}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#B91C1C] dark:text-[#FCA5A5] hover:bg-[#FEF2F2] dark:hover:bg-[#2B1414] rounded-md"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Delete</span>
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

      {/* Supported Platforms Reference */}
      {platforms.length > 0 && (
        <section className="bg-white dark:bg-[#111714] border border-neutral-200 dark:border-[#212D27] rounded-xl p-6">
          <h2 className="text-base font-display font-semibold text-neutral-950 dark:text-white">
            Supported predefined platforms
          </h2>
          <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
            Returned live from <code className="font-mono">GET /api/v1/destinations/platforms</code>
          </p>
          <div className="mt-4 flex flex-wrap gap-x-4 gap-y-2 text-xs text-neutral-700 dark:text-neutral-300">
            {platforms.map((p, idx) => (
              <span key={p.id || p.slug || p.key || idx} className="inline-flex items-center gap-2">
                <span className="font-medium">{p.name || p.slug || p.key || p.id}</span>
                {idx < platforms.length - 1 && (
                  <span className="text-neutral-300 dark:text-neutral-700" aria-hidden="true">·</span>
                )}
              </span>
            ))}
          </div>
        </section>
      )}

      {/* Create / Edit Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg bg-white dark:bg-[#121815] border border-neutral-200 dark:border-[#24302A] rounded-xl p-6 shadow-xl">
            <div className="flex items-start justify-between gap-4">
              <h3 className="text-lg font-display font-semibold text-neutral-950 dark:text-white">
                {editing ? 'Edit destination' : 'Add destination'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Close modal"
                className="p-1 text-neutral-500 hover:text-neutral-900 dark:hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="mt-5 space-y-4">
              <div>
                <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300 mb-1.5">
                  Name
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. PWXGlobal Main YouTube"
                  className="w-full px-3 py-2 text-sm bg-white dark:bg-[#0B0F0D] border border-neutral-300 dark:border-[#2A3831] rounded-lg text-neutral-950 dark:text-white"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300 mb-1.5">
                  Platform
                </label>
                {platforms.length > 0 ? (
                  <select
                    value={platform}
                    onChange={(e) => handlePlatformSelect(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-white dark:bg-[#0B0F0D] border border-neutral-300 dark:border-[#2A3831] rounded-lg text-neutral-950 dark:text-white"
                  >
                    <option value="">Custom RTMP / SRT</option>
                    {platforms.map((p, idx) => {
                      const val = p.slug || p.key || p.id || p.name || '';
                      return (
                        <option key={`${val}-${idx}`} value={val}>
                          {p.name || val}
                        </option>
                      );
                    })}
                  </select>
                ) : (
                  <input
                    type="text"
                    value={platform}
                    onChange={(e) => setPlatform(e.target.value)}
                    placeholder="youtube, twitch, kick, or custom"
                    className="w-full px-3 py-2 text-sm bg-white dark:bg-[#0B0F0D] border border-neutral-300 dark:border-[#2A3831] rounded-lg text-neutral-950 dark:text-white"
                  />
                )}
              </div>

              <div>
                <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300 mb-1.5">
                  Ingest / RTMP URL
                </label>
                <input
                  type="text"
                  value={rtmpUrl}
                  onChange={(e) => setRtmpUrl(e.target.value)}
                  placeholder="rtmp://live.example.com/app"
                  className="w-full px-3 py-2 text-sm font-mono bg-white dark:bg-[#0B0F0D] border border-neutral-300 dark:border-[#2A3831] rounded-lg text-neutral-950 dark:text-white placeholder:font-sans"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300 mb-1.5">
                  Stream key {editing && <span className="font-normal text-neutral-500">(leave blank to keep existing)</span>}
                </label>
                <input
                  type="password"
                  autoComplete="off"
                  value={streamKey}
                  onChange={(e) => setStreamKey(e.target.value)}
                  placeholder={editing ? 'Unchanged' : 'Enter stream key'}
                  className="w-full px-3 py-2 text-sm font-mono bg-white dark:bg-[#0B0F0D] border border-neutral-300 dark:border-[#2A3831] rounded-lg text-neutral-950 dark:text-white placeholder:font-sans"
                />
              </div>

              <div className="pt-2 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 text-sm font-medium text-neutral-700 dark:text-neutral-200 bg-neutral-100 dark:bg-[#1C2621] hover:bg-neutral-200 dark:hover:bg-[#24302A] rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 text-sm font-semibold text-white bg-[#166534] hover:bg-[#115216] rounded-lg disabled:opacity-60"
                >
                  {saving ? 'Saving…' : editing ? 'Save changes' : 'Create destination'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete destination?"
        description={`Remove "${deleteTarget?.name || deleteTarget?.id}" from your Streamrun account? Configurations referencing it may need to be updated.`}
        confirmLabel="Delete destination"
        destructive
        loading={deleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
      />
    </div>
  );
}
