'use client';

import React, { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Play, Clock, AlertCircle } from 'lucide-react';
import { PayoutStatusBadge } from '@/components/admin/PayoutStatusBadge';
import { adminInputClass, adminLabelClass } from '@/components/admin/formStyles';
import { LoadingSpinner, LoadingState } from '@/components/ui/LoadingSpinner';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useAuth } from '@/context/AuthContext';
import { api, normalizeError } from '@/lib/api';
import { toast } from '@/lib/toast';
import { formatDateOnly } from '@/lib/dates';
import { formatEtb } from '@/lib/money';
import { isAdminUser } from '@/lib/roles';
import { ApiExpertJob, ApiOrderItem } from '@/types/orders';

type ProdFilter = 'not_started' | 'in_progress' | 'completed' | 'all';
type SortMode = 'queue' | 'oldest' | 'newest' | 'eta';

const PROD_FILTERS: { id: ProdFilter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'not_started', label: 'Not Started' },
  { id: 'in_progress', label: 'Ongoing' },
  { id: 'completed', label: 'Completed' },
];

function ProdBadge({ status }: { status: string }) {
  const styles: Record<string, string> = {
    not_started: 'bg-[#2C302E]/5 text-[#2C302E]/60',
    in_progress: 'bg-[#D4A373]/20 text-[#B85D43]',
    completed: 'bg-[#52796F]/10 text-[#52796F]',
  };
  const label =
    status === 'in_progress' ? 'Ongoing' : status === 'completed' ? 'Completed' : 'Not Started';
  return (
    <span
      className={`inline-flex px-3 py-1.5 rounded-full text-[10px] font-bold tracking-widest uppercase ${
        styles[status] || styles.not_started
      }`}
    >
      {label}
    </span>
  );
}

function jobStatus(job: ApiExpertJob): ProdFilter {
  if (job.production_status === 'completed' || job.expert_completed_at) {
    return 'completed';
  }
  if (job.expert_started_at || job.production_status === 'in_progress') {
    return 'in_progress';
  }
  return 'not_started';
}

export default function ExpertPage() {
  const { user, isAuthenticated, isLoading: authLoading } = useAuth();
  const queryClient = useQueryClient();
  const [prodFilter, setProdFilter] = useState<ProdFilter>('all');
  const [sortMode, setSortMode] = useState<SortMode>('queue');
  const [daysDraft, setDaysDraft] = useState<Record<number, string>>({});
  const [error, setError] = useState('');
  const [pendingId, setPendingId] = useState<number | null>(null);
  const asAdmin = isAdminUser(user);

  const {
    data: jobs = [],
    isLoading,
    isError,
    error: jobsError,
    refetch,
  } = useQuery({
    queryKey: ['expert-jobs', user?.id, user?.role],
    enabled: isAuthenticated && !authLoading,
    queryFn: async () => {
      const data = await api.get<ApiExpertJob[]>('/orders/expert/jobs/');
      if (!Array.isArray(data)) {
        throw new Error('Unexpected jobs response from API.');
      }
      return data;
    },
    staleTime: 10 * 1000,
    refetchOnWindowFocus: true,
    retry: 2,
  });

  const startMutation = useMutation({
    mutationFn: (vars: { id: number; days: number }) =>
      api.post<ApiOrderItem>(`/orders/items/${vars.id}/expert/start/`, { days: vars.days }),
    onMutate: (vars) => {
      setPendingId(vars.id);
      setError('');
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['expert-jobs'] });
      toast.success('Production schedule saved.', 'Updated');
    },
    onError: (err) => {
      const msg = normalizeError(err);
      setError(msg);
      toast.error(msg, 'Couldn’t update job');
    },
    onSettled: () => setPendingId(null),
  });

  const completeMutation = useMutation({
    mutationFn: (id: number) => api.post<ApiOrderItem>(`/orders/items/${id}/expert/complete/`, {}),
    onMutate: (id) => {
      setPendingId(id);
      setError('');
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['expert-jobs'] });
      toast.success('Piece marked finished.', 'Completed');
    },
    onError: (err) => {
      const msg = normalizeError(err);
      setError(msg);
      toast.error(msg, 'Couldn’t finish job');
    },
    onSettled: () => setPendingId(null),
  });

  const myJobs = useMemo(() => {
    let list = [...jobs];
    if (prodFilter !== 'all') {
      list = list.filter((o) => jobStatus(o) === prodFilter);
    }
    list.sort((a, b) => {
      if (sortMode === 'queue') {
        const ap = a.queue_position ?? 9999;
        const bp = b.queue_position ?? 9999;
        if (ap !== bp) return ap - bp;
        const ae = a.queue_entered_at ? new Date(a.queue_entered_at).getTime() : Number.MAX_SAFE_INTEGER;
        const be = b.queue_entered_at ? new Date(b.queue_entered_at).getTime() : Number.MAX_SAFE_INTEGER;
        if (ae !== be) return ae - be;
        return a.id - b.id;
      }
      if (sortMode === 'newest') {
        return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
      }
      if (sortMode === 'eta') {
        const ae = a.estimated_ready_at
          ? new Date(a.estimated_ready_at).getTime()
          : Number.MAX_SAFE_INTEGER;
        const be = b.estimated_ready_at
          ? new Date(b.estimated_ready_at).getTime()
          : Number.MAX_SAFE_INTEGER;
        if (ae !== be) return ae - be;
        return (a.queue_position ?? 9999) - (b.queue_position ?? 9999);
      }
      return new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
    });
    return list;
  }, [jobs, prodFilter, sortMode]);

  const counts = useMemo(() => {
    return {
      not_started: jobs.filter((o) => jobStatus(o) === 'not_started').length,
      in_progress: jobs.filter((o) => jobStatus(o) === 'in_progress').length,
      completed: jobs.filter((o) => jobStatus(o) === 'completed').length,
    };
  }, [jobs]);

  return (
    <div>
      {error && (
        <div className="mb-4 rounded-2xl bg-[#B85D43]/10 border border-[#B85D43]/20 px-4 py-3 text-xs font-medium text-[#B85D43]">
          {error}
        </div>
      )}

      {isError && (
        <div className="mb-4 rounded-2xl bg-[#B85D43]/10 border border-[#B85D43]/20 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <p className="text-xs font-medium text-[#B85D43]">Couldn’t load your jobs.</p>
            <p className="text-[11px] text-[#B85D43]/80 mt-1">{normalizeError(jobsError)}</p>
            <p className="text-[11px] text-[#2C302E]/55 mt-1">
              Sign in as the expert account that was assigned on Admin → Orders, then retry.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void refetch()}
            className="text-[10px] uppercase tracking-widest font-bold text-[#B85D43] underline shrink-0"
          >
            Retry
          </button>
        </div>
      )}

      {asAdmin && !isError && (
        <div className="mb-4 rounded-2xl bg-[#52796F]/10 border border-[#52796F]/20 px-4 py-3 text-xs font-medium text-[#52796F]">
          Viewing as admin — showing every line that has an assigned expert.
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-8">
        {(
          [
            ['not_started', 'Not Started', counts.not_started],
            ['in_progress', 'Ongoing', counts.in_progress],
            ['completed', 'Completed', counts.completed],
          ] as const
        ).map(([id, label, count]) => (
          <button
            key={id}
            type="button"
            onClick={() => setProdFilter(id)}
            className={`rounded-[24px] border p-5 text-left transition-all ${
              prodFilter === id
                ? 'border-[#B85D43] bg-[#FDFBF7] shadow-sm'
                : 'border-[#EFEBE4] bg-[#EFEBE4]/40 hover:border-[#D4A373]/50'
            }`}
          >
            <p className="text-[10px] uppercase tracking-widest font-bold text-[#2C302E]/50">
              {label}
            </p>
            <p className="font-serif text-3xl font-bold mt-1">{count}</p>
          </button>
        ))}
      </div>

      <div className="flex flex-col sm:flex-row gap-3 mb-8">
        <div className="inline-flex items-center gap-1.5 p-1.5 rounded-full bg-[#EFEBE4]/85 border border-[#EFEBE4] min-w-max overflow-x-auto">
          {PROD_FILTERS.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setProdFilter(f.id)}
              className={`px-4 py-2 rounded-full text-[10px] uppercase tracking-widest font-bold whitespace-nowrap ${
                prodFilter === f.id
                  ? 'bg-[#B85D43] text-white'
                  : 'text-[#2C302E]/70 hover:bg-[#FDFBF7]'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
        <Select value={sortMode} onValueChange={(v) => setSortMode(v as SortMode)}>
          <SelectTrigger variant="pill" aria-label="Sort jobs">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="queue">Queue Order</SelectItem>
            <SelectItem value="oldest">Oldest First</SelectItem>
            <SelectItem value="newest">Newest First</SelectItem>
            <SelectItem value="eta">Soonest ETA</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <div className="space-y-4">
        {(isLoading || authLoading) && <LoadingState label="Loading jobs" className="py-8" />}
        {!isLoading && !authLoading && !isError && myJobs.length === 0 && (
          <div className="rounded-[28px] border border-[#EFEBE4] bg-[#EFEBE4]/40 p-12 text-center">
            <p className="font-serif text-2xl text-[#2C302E]">
              {jobs.length === 0 ? 'No jobs assigned yet.' : 'No jobs in this filter.'}
            </p>
            <p className="text-sm font-medium text-[#2C302E]/60 mt-2">
              {jobs.length === 0
                ? asAdmin
                  ? 'Assign an expert per line on Admin → Orders. Jobs appear here as soon as they are assigned.'
                  : 'Ask admin to assign order lines to your expert account on Admin → Orders. They show up here immediately (you can start after the deposit is verified).'
                : 'Try another status filter to see the rest of your queue.'}
            </p>
            {jobs.length > 0 && prodFilter !== 'all' && (
              <button
                type="button"
                onClick={() => setProdFilter('all')}
                className="mt-4 text-[10px] uppercase tracking-widest font-bold text-[#B85D43]"
              >
                Show all
              </button>
            )}
          </div>
        )}

        {myJobs.map((job) => {
          const status = jobStatus(job);
          const depositReady = Boolean(job.has_minimum_deposit);
          const waitingDeposit = !depositReady && status !== 'completed';
          const suggested = Math.min(
            365,
            Math.max(
              1,
              Number(
                job.production_days_override ||
                  job.effective_production_days ||
                  job.production_days_base ||
                  14
              ) || 14
            )
          );
          const draftDays = daysDraft[job.id] ?? String(suggested);
          const parseDays = () =>
            Math.min(365, Math.max(1, Math.round(Number(draftDays) || suggested)));
          const busy = pendingId === job.id;
          const canStart = status === 'not_started' && depositReady;
          const canUpdate = status === 'in_progress';
          const canComplete = status === 'in_progress' && Boolean(job.expert_started_at);

          return (
            <div
              key={job.id}
              className="rounded-[28px] border border-[#EFEBE4] bg-[#FDFBF7] p-6 sm:p-8 hover:border-[#D4A373]/50 transition-all"
            >
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 mb-5 pb-5 border-b border-[#EFEBE4]">
                <div>
                  <p className="font-mono text-xs font-bold uppercase tracking-widest mb-2">
                    Order #{job.order_id}
                    {job.queue_position ? ` · Queue #${job.queue_position}` : ''}
                    {job.assigned_expert_name ? ` · ${job.assigned_expert_name}` : ''}
                  </p>
                  <p className="font-serif text-xl font-bold text-[#2C302E]">
                    {job.product_name}
                    {job.size ? ` · ${job.size}` : ''}
                  </p>
                  <p className="text-[10px] uppercase tracking-widest font-bold text-[#2C302E]/50 mt-1">
                    Qty {job.quantity} · line {formatEtb(job.line_total)}
                  </p>
                  <p className="text-xs font-medium text-[#2C302E]/50 mt-2">
                    Ordered {new Date(job.created_at).toLocaleDateString()}
                    {job.estimated_ready_at
                      ? ` · ready ~${formatDateOnly(job.estimated_ready_at)}`
                      : ''}
                    {typeof job.estimated_days_remaining === 'number'
                      ? ` · ~${job.estimated_days_remaining}d left`
                      : ''}
                  </p>
                  <p className="text-[10px] font-medium text-[#2C302E]/40 mt-1">
                    Job length:{' '}
                    {job.production_days_override
                      ? `${job.production_days_override}d (override)`
                      : `${job.production_days_base || suggested}d base`}
                  </p>
                  {job.expert_fee != null && (
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <span className="font-mono text-sm font-bold text-[#2C302E]">
                        Your pay {formatEtb(job.expert_fee)}
                      </span>
                      {job.expert_payout_status && (
                        <PayoutStatusBadge status={job.expert_payout_status} forExpert />
                      )}
                    </div>
                  )}
                </div>
                <ProdBadge status={status} />
              </div>

              {(job.shipping_address || job.notes) && (
                <div className="rounded-2xl bg-[#EFEBE4]/40 border border-[#EFEBE4] p-4 mb-5 space-y-2">
                  {job.shipping_address ? (
                    <div>
                      <p className={adminLabelClass}>Ship / contact</p>
                      <p className="text-sm font-medium text-[#2C302E] mt-1 whitespace-pre-wrap">
                        {job.shipping_address}
                      </p>
                    </div>
                  ) : null}
                  {job.notes ? (
                    <div>
                      <p className={adminLabelClass}>Order notes</p>
                      <p className="text-sm font-medium text-[#2C302E]/80 mt-1 whitespace-pre-wrap">
                        {job.notes}
                      </p>
                    </div>
                  ) : null}
                </div>
              )}

              {waitingDeposit && (
                <div className="mb-5 rounded-2xl border border-[#D4A373]/40 bg-[#D4A373]/10 px-4 py-3 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 text-[#B85D43] shrink-0 mt-0.5" />
                  <p className="text-xs font-medium text-[#2C302E]/70">
                    Waiting on the 50% deposit. You’ll join the production queue and can start
                    making once payment is verified.
                  </p>
                </div>
              )}

              {status !== 'completed' && (
                <div className="rounded-2xl bg-[#EFEBE4]/50 border border-[#EFEBE4] p-4 mb-5">
                  <label className={adminLabelClass}>Days to finish</label>
                  <div className="flex flex-wrap gap-2 mt-2">
                    <input
                      type="number"
                      min={1}
                      max={365}
                      step={1}
                      disabled={waitingDeposit || busy}
                      className={`${adminInputClass} max-w-[120px] disabled:opacity-50`}
                      value={draftDays}
                      onChange={(e) =>
                        setDaysDraft((prev) => ({ ...prev, [job.id]: e.target.value }))
                      }
                    />
                  </div>
                  <p className="text-[10px] font-medium text-[#2C302E]/45 mt-2 flex items-center gap-1">
                    <Clock className="w-3 h-3" />
                    Overrides this job’s length and recalculates everyone behind you in the queue.
                  </p>
                </div>
              )}

              <div className="flex flex-wrap gap-2">
                {canStart && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      startMutation.mutate({
                        id: job.id,
                        days: parseDays(),
                      })
                    }
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#B85D43] text-white text-[10px] uppercase tracking-widest font-bold hover:bg-[#9c4d37] disabled:opacity-50"
                  >
                    {busy ? (
                      <LoadingSpinner size="sm" className="text-white" />
                    ) : (
                      <Play className="w-3.5 h-3.5" />
                    )}
                    {busy ? 'Starting…' : 'Start Making'}
                  </button>
                )}
                {canUpdate && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      startMutation.mutate({
                        id: job.id,
                        days: parseDays(),
                      })
                    }
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full border border-[#2C302E]/15 text-[10px] uppercase tracking-widest font-bold hover:bg-[#FDFBF7] disabled:opacity-50"
                  >
                    {busy && <LoadingSpinner size="sm" />}
                    {busy ? 'Saving…' : 'Update Days'}
                  </button>
                )}
                {canComplete && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => completeMutation.mutate(job.id)}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#52796F] text-white text-[10px] uppercase tracking-widest font-bold hover:bg-[#3f5c55] disabled:opacity-50"
                  >
                    {busy ? (
                      <LoadingSpinner size="sm" className="text-white" />
                    ) : (
                      <CheckCircle2 className="w-3.5 h-3.5" />
                    )}
                    {busy ? 'Finishing…' : 'Mark Finished'}
                  </button>
                )}
                {status === 'not_started' && !depositReady && (
                  <p className="text-xs font-medium text-[#2C302E]/50 self-center">
                    Start unlocks after deposit verification.
                  </p>
                )}
                {status === 'completed' && (
                  <p className="text-xs font-medium text-[#52796F]">
                    Finished{' '}
                    {job.expert_completed_at
                      ? new Date(job.expert_completed_at).toLocaleDateString()
                      : ''}
                  </p>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
