'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft } from 'lucide-react';
import { LoadingSpinner, LoadingState } from '@/components/ui/LoadingSpinner';
import { api, normalizeError } from '@/lib/api';
import { asArray } from '@/lib/asArray';
import { WS_BASE_URL } from '@/lib/config';
import { toast } from '@/lib/toast';
import type { ApiConversation, ApiMessage } from '@/types/messaging';

const WS_BASE = WS_BASE_URL;

export const InboxPanel: React.FC<{
  allowCreate?: boolean;
  allowClose?: boolean;
  linkedOrderId?: number;
}> = ({ allowCreate = true, allowClose = false, linkedOrderId }) => {
  const queryClient = useQueryClient();
  const [activeId, setActiveId] = useState<number | null>(null);
  const [body, setBody] = useState('');
  const [subject, setSubject] = useState('');
  const [error, setError] = useState('');
  const [liveMessages, setLiveMessages] = useState<ApiMessage[]>([]);
  const [composing, setComposing] = useState(false);
  const wsRef = useRef<WebSocket | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  const {
    data: conversations = [],
    isLoading,
    isError: conversationsError,
    refetch: refetchConversations,
  } = useQuery({
    queryKey: ['conversations'],
    queryFn: async () => asArray<ApiConversation>(await api.get('/messaging/conversations/')),
  });

  const active = useMemo(
    () => conversations.find((c) => c.id === activeId) || null,
    [conversations, activeId]
  );

  const showThread = activeId != null || composing;

  useEffect(() => {
    if (active) setLiveMessages(active.messages || []);
  }, [active]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [liveMessages.length, activeId]);

  useEffect(() => {
    if (!activeId) return;
    let cancelled = false;
    let ws: WebSocket | null = null;

    void (async () => {
      const ticketRes = await fetch('/api/auth/ws-ticket', { credentials: 'include' });
      if (!ticketRes.ok || cancelled) return;
      const ticket = (await ticketRes.json()) as { access?: string };
      if (!ticket.access || cancelled) return;

      ws = new WebSocket(`${WS_BASE}/chat/${activeId}/`, [
        'keku-jwt',
        encodeURIComponent(ticket.access),
      ]);
      wsRef.current = ws;
      ws.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data) as ApiMessage & { type?: string };
          if (data.body) {
            setLiveMessages((prev) => {
              if (prev.some((m) => m.id === data.id)) return prev;
              return [...prev, data as ApiMessage];
            });
          }
        } catch {
          // ignore non-json
        }
      };
      void api.post(`/messaging/conversations/${activeId}/read/`).catch(() => undefined);
    })();

    return () => {
      cancelled = true;
      ws?.close();
      wsRef.current = null;
    };
  }, [activeId]);

  const createMutation = useMutation({
    mutationFn: () => {
      if (!body.trim()) {
        throw new Error('Please write a message before starting a conversation.');
      }
      return api.post<ApiConversation>('/messaging/conversations/', {
        subject: subject.trim() || 'Support',
        body: body.trim(),
        order_id: linkedOrderId,
      });
    },
    onSuccess: (conv) => {
      void queryClient.invalidateQueries({ queryKey: ['conversations'] });
      setActiveId(conv.id);
      setComposing(false);
      setBody('');
      setSubject('');
      setError('');
      toast.success('The studio will reply in this thread.', 'Conversation started');
    },
    onError: (err) => {
      const msg = normalizeError(err);
      setError(msg);
      toast.error(msg, 'Couldn’t start conversation');
    },
  });

  const sendMutation = useMutation({
    mutationFn: () =>
      api.post<ApiMessage>(`/messaging/conversations/${activeId}/messages/`, { body }),
    onSuccess: (msg) => {
      setLiveMessages((prev) => {
        if (prev.some((m) => m.id === msg.id)) return prev;
        return [...prev, msg];
      });
      setBody('');
      void queryClient.invalidateQueries({ queryKey: ['conversations'] });
    },
    onError: (err) => {
      const msg = normalizeError(err);
      setError(msg);
      toast.error(msg, 'Message not sent');
    },
  });

  const closeMutation = useMutation({
    mutationFn: () => api.post(`/messaging/conversations/${activeId}/close/`),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['conversations'] });
      toast.info('This conversation is closed.', 'Thread closed');
    },
    onError: (err) => {
      const msg = normalizeError(err);
      setError(msg);
      toast.error(msg, 'Couldn’t close thread');
    },
  });

  const backToList = () => {
    setActiveId(null);
    setComposing(false);
    setError('');
    setBody('');
    setSubject('');
  };

  const listPane = (
    <div className="rounded-[24px] border border-[#EFEBE4] bg-[#FDFBF7] overflow-hidden flex flex-col min-h-[360px] lg:min-h-[480px]">
      <div className="px-4 py-3.5 border-b border-[#EFEBE4] flex items-center justify-between gap-2">
        <p className="text-[10px] uppercase tracking-widest font-bold">Conversations</p>
        {allowCreate ? (
          <button
            type="button"
            onClick={() => {
              setActiveId(null);
              setComposing(true);
              setError('');
            }}
            className="text-[10px] uppercase tracking-widest font-bold text-[#B85D43] hover:underline"
          >
            New
          </button>
        ) : null}
      </div>
      <div className="flex-1 overflow-y-auto max-h-[55vh] lg:max-h-none">
        {isLoading && <LoadingState label="Loading conversations" className="py-8" size="md" />}
        {conversationsError && (
          <div className="p-6 space-y-2 text-center">
            <p className="text-xs text-[#B85D43]">Couldn’t load conversations.</p>
            <button
              type="button"
              onClick={() => void refetchConversations()}
              className="text-[10px] uppercase tracking-widest font-bold text-[#B85D43] underline"
            >
              Retry
            </button>
          </div>
        )}
        {!isLoading && !conversationsError && conversations.length === 0 && (
          <div className="p-8 text-center space-y-3">
            <p className="font-serif text-xl text-[#2C302E]">No conversations yet.</p>
            <p className="text-sm text-[#2C302E]/55">
              Start a thread and the studio will reply here.
            </p>
            {allowCreate ? (
              <button
                type="button"
                onClick={() => setComposing(true)}
                className="inline-flex items-center justify-center px-5 py-3 rounded-full bg-[#B85D43] text-white text-[10px] uppercase tracking-widest font-bold"
              >
                Start a conversation
              </button>
            ) : null}
          </div>
        )}
        {conversations.map((c) => (
          <button
            key={c.id}
            type="button"
            onClick={() => {
              setComposing(false);
              setActiveId(c.id);
              setError('');
            }}
            className={`w-full text-left px-4 py-3.5 border-b border-[#EFEBE4]/70 transition-colors ${
              activeId === c.id ? 'bg-[#EFEBE4]' : 'hover:bg-[#EFEBE4]/40'
            }`}
          >
            <div className="flex items-start justify-between gap-2">
              <p className="font-serif font-bold text-sm truncate">
                {c.subject || `Thread #${c.id}`}
              </p>
              {c.unread_count ? (
                <span className="shrink-0 min-w-[1.25rem] h-5 px-1.5 rounded-full bg-[#B85D43] text-white text-[10px] font-bold flex items-center justify-center">
                  {c.unread_count}
                </span>
              ) : null}
            </div>
            <p className="text-[10px] text-[#2C302E]/50 mt-1">
              {new Date(c.updated_at).toLocaleDateString()}
              {c.is_closed ? ' · Closed' : ''}
            </p>
          </button>
        ))}
      </div>
    </div>
  );

  const threadPane = (
    <div className="rounded-[24px] border border-[#EFEBE4] bg-[#FDFBF7] flex flex-col min-h-[420px] lg:min-h-[480px]">
      {error ? (
        <div className="m-4 rounded-2xl bg-[#B85D43]/10 px-3 py-2 text-xs text-[#B85D43]">
          {error}
        </div>
      ) : null}

      {/* Mobile back */}
      <div className="lg:hidden px-3 pt-3">
        <button
          type="button"
          onClick={backToList}
          className="inline-flex items-center gap-1.5 text-[10px] uppercase tracking-widest font-bold text-[#2C302E]/55 hover:text-[#B85D43] transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Back to inbox
        </button>
      </div>

      {composing && allowCreate && !active ? (
        <div className="p-5 sm:p-6 space-y-4 flex-1">
          <h3 className="font-serif text-2xl text-[#2C302E]">Start a conversation</h3>
          <input
            className="w-full rounded-2xl border border-[#EFEBE4] px-4 py-3.5 text-sm bg-white/60"
            placeholder="Subject"
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
          />
          <textarea
            className="w-full rounded-2xl border border-[#EFEBE4] px-4 py-3.5 text-sm bg-white/60 min-h-[120px]"
            rows={4}
            placeholder="How can we help?"
            value={body}
            onChange={(e) => setBody(e.target.value)}
          />
          <button
            type="button"
            disabled={createMutation.isPending || !body.trim()}
            onClick={() => createMutation.mutate()}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-full bg-[#B85D43] text-white text-[10px] uppercase tracking-widest font-bold disabled:opacity-50"
          >
            {createMutation.isPending ? (
              <LoadingSpinner size="sm" className="text-white" />
            ) : null}
            Send
          </button>
        </div>
      ) : null}

      {active ? (
        <>
          <div className="px-5 py-4 border-b border-[#EFEBE4] flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="font-serif text-lg sm:text-xl font-bold truncate">
                {active.subject || `Thread #${active.id}`}
              </p>
              {active.is_closed ? (
                <p className="text-[10px] uppercase tracking-widest font-bold text-[#B85D43] mt-1">
                  Closed
                </p>
              ) : null}
            </div>
            {allowClose && !active.is_closed ? (
              <button
                type="button"
                disabled={closeMutation.isPending}
                onClick={() => closeMutation.mutate()}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-full border border-[#B85D43]/30 text-[#B85D43] text-[10px] uppercase tracking-widest font-bold disabled:opacity-50 shrink-0"
              >
                {closeMutation.isPending && <LoadingSpinner size="sm" />}
                Close
              </button>
            ) : null}
          </div>

          <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-3 max-h-[45vh] lg:max-h-[360px]">
            {liveMessages.map((m) => (
              <div key={m.id} className="rounded-2xl bg-[#EFEBE4]/50 px-4 py-3">
                <p className="text-[10px] uppercase tracking-widest font-bold text-[#2C302E]/40 mb-1">
                  {m.sender_email} · {new Date(m.created_at).toLocaleString()}
                </p>
                <p className="text-sm font-medium whitespace-pre-wrap">{m.body}</p>
              </div>
            ))}
            <div ref={messagesEndRef} />
          </div>

          {!active.is_closed ? (
            <div className="p-3 sm:p-4 border-t border-[#EFEBE4] flex gap-2">
              <input
                className="flex-1 rounded-full border border-[#EFEBE4] px-4 py-3.5 text-sm bg-white/60 min-w-0"
                placeholder="Write a message…"
                value={body}
                onChange={(e) => setBody(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && body.trim()) sendMutation.mutate();
                }}
              />
              <button
                type="button"
                disabled={!body.trim() || sendMutation.isPending}
                onClick={() => sendMutation.mutate()}
                className="inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-full bg-[#2C302E] text-white text-[10px] uppercase tracking-widest font-bold disabled:opacity-50 shrink-0"
              >
                {sendMutation.isPending ? (
                  <LoadingSpinner size="sm" className="text-white" />
                ) : (
                  'Send'
                )}
              </button>
            </div>
          ) : null}
        </>
      ) : null}

      {!composing && !active && allowCreate ? (
        <div className="hidden lg:flex flex-1 flex-col items-center justify-center p-8 text-center space-y-3">
          <p className="font-serif text-2xl text-[#2C302E]">Select a conversation</p>
          <p className="text-sm text-[#2C302E]/55 max-w-xs">
            Or start a new thread — the studio replies here.
          </p>
          <button
            type="button"
            onClick={() => setComposing(true)}
            className="inline-flex items-center justify-center px-5 py-3 rounded-full bg-[#B85D43] text-white text-[10px] uppercase tracking-widest font-bold"
          >
            New conversation
          </button>
        </div>
      ) : null}
    </div>
  );

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[280px_1fr] gap-4">
      {/* Mobile: list OR thread; desktop: both panes */}
      <div className={showThread ? 'hidden lg:block' : 'block'}>{listPane}</div>
      <div className={showThread ? 'block' : 'hidden lg:block'}>{threadPane}</div>
    </div>
  );
};
