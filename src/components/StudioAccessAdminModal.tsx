import React, { useCallback, useEffect, useState } from 'react';
import { Check, Loader2, RefreshCw, X } from 'lucide-react';
import type { User } from 'firebase/auth';
import {
  decideStudioWaitlistEntryRecord,
  fetchStudioSignupAdminRecord,
  setStudioSignupModeRecord,
  type StudioSignupMode,
  type StudioWaitlistEntryRecord,
} from '../services/workspaceRepository';

const MODE_OPTIONS: { value: StudioSignupMode; label: string; description: string }[] = [
  {
    value: 'invite',
    label: 'Invitation only',
    description: 'New studios join only with an invitation you issue.',
  },
  {
    value: 'waitlist',
    label: 'Waitlist',
    description: 'Anyone signed in can request access; you approve each request.',
  },
  {
    value: 'open',
    label: 'Open',
    description: 'Any verified account can create a studio workspace (max 5 per account).',
  },
];

function formatDate(iso: string): string {
  try {
    return new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
  } catch {
    return iso;
  }
}

/**
 * Platform-operator panel: switch the studio signup mode and review waitlist requests.
 * Every action is authorized again on the server.
 */
export function StudioAccessAdminModal({ user, onClose }: { user: User; onClose: () => void }) {
  const [mode, setMode] = useState<StudioSignupMode | null>(null);
  const [entries, setEntries] = useState<StudioWaitlistEntryRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [savingMode, setSavingMode] = useState<StudioSignupMode | null>(null);
  const [deciding, setDeciding] = useState<string | null>(null);
  const [filter, setFilter] = useState<'pending' | 'all'>('pending');

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchStudioSignupAdminRecord(user);
      setMode(res.mode);
      setEntries(res.entries);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load studio access settings.');
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    void load();
  }, [load]);

  const changeMode = async (next: StudioSignupMode) => {
    if (next === mode) return;
    if (next === 'open' && !window.confirm('Open studio sign-up to everyone? Any verified account will be able to create a workspace.')) {
      return;
    }
    setSavingMode(next);
    setError(null);
    try {
      const res = await setStudioSignupModeRecord(user, next);
      setMode(res.mode);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not change the signup mode.');
    } finally {
      setSavingMode(null);
    }
  };

  const decide = async (uid: string, decision: 'approve' | 'decline') => {
    setDeciding(uid);
    setError(null);
    try {
      const { entry } = await decideStudioWaitlistEntryRecord(user, uid, decision);
      setEntries((prev) => prev.map((e) => (e.uid === uid ? entry : e)));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save the decision.');
    } finally {
      setDeciding(null);
    }
  };

  const pendingCount = entries.filter((e) => e.status === 'pending').length;
  const visible = filter === 'pending' ? entries.filter((e) => e.status === 'pending') : entries;

  return (
    <div
      className="fixed inset-0 overflow-y-auto overscroll-contain z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="studio-access-title"
    >
      <div className="w-full my-auto max-w-2xl max-h-[90dvh] overflow-y-auto rounded-2xl yille-solid-card border border-[var(--border-subtle)] shadow-2xl p-6 sm:p-8 space-y-6">
        <div className="flex items-center justify-between">
          <h3 id="studio-access-title" className="text-base font-semibold text-[#111114] dark:text-[#F5F5F7] font-display">
            Studio access
          </h3>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => void load()}
              aria-label="Refresh"
              className="p-1 rounded-lg text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="p-1 rounded-lg text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {error && (
          <div className="p-3 text-xs rounded-lg bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-900 text-red-700 dark:text-red-300">
            {error}
          </div>
        )}

        <section className="space-y-2">
          <h4 className="text-xs font-semibold text-zinc-600 dark:text-zinc-400">Sign-up mode</h4>
          <div className="grid gap-2 sm:grid-cols-3">
            {MODE_OPTIONS.map((opt) => {
              const active = mode === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  disabled={loading || savingMode !== null}
                  onClick={() => void changeMode(opt.value)}
                  aria-pressed={active}
                  className={`text-left p-3 rounded-xl border transition-colors disabled:opacity-60 ${
                    active
                      ? 'border-zinc-900 dark:border-zinc-100 bg-[var(--surface-elevated)]'
                      : 'border-[var(--border-subtle)] hover:border-zinc-400 dark:hover:border-zinc-600'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#111114] dark:text-[#F5F5F7]">{opt.label}</span>
                    {savingMode === opt.value ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-zinc-500" />
                    ) : active ? (
                      <Check className="w-3.5 h-3.5 text-zinc-900 dark:text-zinc-100" />
                    ) : null}
                  </div>
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-1 leading-relaxed">{opt.description}</p>
                </button>
              );
            })}
          </div>
          <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
            Takes effect immediately. Existing studios and invitations are not affected.
          </p>
        </section>

        <section className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h4 className="text-xs font-semibold text-zinc-600 dark:text-zinc-400">
              Waitlist requests{pendingCount > 0 ? ` · ${pendingCount} pending` : ''}
            </h4>
            <div className="flex items-center gap-1 text-[11px]">
              {(['pending', 'all'] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setFilter(f)}
                  aria-pressed={filter === f}
                  className={`px-2 py-1 rounded-md ${
                    filter === f
                      ? 'bg-[var(--surface-elevated)] text-[#111114] dark:text-[#F5F5F7] font-medium'
                      : 'text-zinc-500 dark:text-zinc-400'
                  }`}
                >
                  {f === 'pending' ? 'Pending' : 'All'}
                </button>
              ))}
            </div>
          </div>

          {loading ? (
            <div className="py-6 flex justify-center">
              <Loader2 className="w-4 h-4 animate-spin text-zinc-400" />
            </div>
          ) : visible.length === 0 ? (
            <p className="py-4 text-xs text-zinc-500 dark:text-zinc-400 text-center">
              {filter === 'pending' ? 'No pending requests.' : 'No requests yet.'}
            </p>
          ) : (
            <ul className="divide-y divide-[var(--border-subtle)] border border-[var(--border-subtle)] rounded-xl">
              {visible.map((entry) => (
                <li key={entry.uid} className="p-3 sm:p-4 space-y-2 text-xs">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-semibold text-[#111114] dark:text-[#F5F5F7] truncate">{entry.studioName}</div>
                      <div className="text-zinc-500 dark:text-zinc-400 truncate">
                        {entry.displayName ? `${entry.displayName} · ` : ''}
                        {entry.email}
                      </div>
                    </div>
                    <span className="text-[11px] text-zinc-500 dark:text-zinc-400 shrink-0">
                      {entry.status === 'pending'
                        ? formatDate(entry.createdAt)
                        : `${entry.status === 'approved' ? 'Approved' : 'Declined'} · ${formatDate(entry.decidedAt || entry.updatedAt)}`}
                    </span>
                  </div>
                  {entry.website && (
                    <a
                      href={entry.website}
                      target="_blank"
                      rel="noopener noreferrer nofollow"
                      className="yille-link break-all"
                    >
                      {entry.website}
                    </a>
                  )}
                  {entry.message && (
                    <p className="text-zinc-600 dark:text-zinc-400 leading-relaxed whitespace-pre-line">{entry.message}</p>
                  )}
                  {entry.status === 'pending' && (
                    <div className="flex items-center gap-2 pt-1">
                      <button
                        type="button"
                        disabled={deciding !== null}
                        onClick={() => void decide(entry.uid, 'approve')}
                        className="py-1.5 px-3 rounded-lg yille-btn-primary font-semibold inline-flex items-center gap-1.5 disabled:opacity-60"
                      >
                        {deciding === entry.uid && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                        <span>Approve</span>
                      </button>
                      <button
                        type="button"
                        disabled={deciding !== null}
                        onClick={() => void decide(entry.uid, 'decline')}
                        className="py-1.5 px-3 rounded-lg yille-btn-secondary font-medium disabled:opacity-60"
                      >
                        Decline
                      </button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
          <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
            Approved accounts can create their studio the next time they open Yillee. No email is sent automatically — let them know yourself.
          </p>
        </section>
      </div>
    </div>
  );
}
