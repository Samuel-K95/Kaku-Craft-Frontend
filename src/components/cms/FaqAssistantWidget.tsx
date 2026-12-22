'use client';

import React, { useEffect, useRef, useState } from 'react';
import { MessageCircleQuestion, X, Send, ChevronDown, ChevronUp } from 'lucide-react';
import { LoadingSpinner } from '@/components/ui/LoadingSpinner';
import { api, normalizeError } from '@/lib/api';
import { toast } from '@/lib/toast';

type ChatRole = 'user' | 'assistant';

interface ChatMessage {
  id: string;
  role: ChatRole;
  content: string;
  sources?: { title: string; snippet: string; score: number }[];
}

interface AskResponse {
  answer?: string;
  response?: string;
  matched?: string;
  matches?: {
    question?: string;
    title?: string;
    answer?: string;
    snippet?: string;
    score?: number;
  }[];
}

function newId() {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export const FaqAssistantWidget: React.FC = () => {
  const [open, setOpen] = useState(false);
  const [question, setQuestion] = useState('');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loading, setLoading] = useState(false);
  const [sourcesOpen, setSourcesOpen] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages, open, loading]);

  const ask = async () => {
    const text = question.trim();
    if (!text || loading) return;

    const userMsg: ChatMessage = { id: newId(), role: 'user', content: text };
    const history = [...messages, userMsg]
      .slice(-6)
      .map((m) => ({ role: m.role, content: m.content }));

    setMessages((prev) => [...prev, userMsg]);
    setQuestion('');
    setLoading(true);
    setSourcesOpen(false);

    try {
      const res = await api.post<AskResponse>(
        '/cms/assistant/ask/',
        { question: text, history: history.slice(0, -1) },
        { requiresAuth: false }
      );
      const answer =
        res.answer || res.response || res.matched || 'No matching studio info found.';
      const sources = (res.matches || [])
        .map((m) => ({
          title: (m.title || m.question || 'Source').trim(),
          snippet: (m.snippet || m.answer || '').trim().slice(0, 180),
          score: typeof m.score === 'number' ? m.score : 0,
        }))
        .filter((s) => s.title);
      setMessages((prev) => [
        ...prev,
        {
          id: newId(),
          role: 'assistant',
          content: answer,
          sources: sources.length ? sources : undefined,
        },
      ]);
    } catch (err) {
      const msg = normalizeError(err);
      toast.error(msg, 'Assistant unavailable');
      setMessages((prev) => [
        ...prev,
        {
          id: newId(),
          role: 'assistant',
          content: 'Sorry — I couldn’t reach the studio assistant just now. Try again in a moment.',
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const lastSources = [...messages].reverse().find((m) => m.role === 'assistant' && m.sources)?.sources;

  return (
    <div className="fixed bottom-5 right-4 sm:bottom-6 sm:right-6 z-[80] select-none pointer-events-none">
      <div className="pointer-events-auto flex flex-col items-end gap-3">
        {open && (
          <div className="w-[min(100vw-1.5rem,380px)] max-h-[min(70vh,560px)] flex flex-col rounded-[28px] border border-[#EFEBE4] bg-[#FDFBF7]/97 backdrop-blur-md shadow-[0_18px_50px_rgba(44,48,46,0.18)] overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-[#EFEBE4] shrink-0">
              <div>
                <p className="font-serif text-lg font-bold text-[#2C302E]">Ask Keku</p>
                <p className="text-[10px] uppercase tracking-widest font-bold text-[#2C302E]/40">
                  Studio assistant
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close assistant"
                className="p-1.5 rounded-full hover:bg-[#EFEBE4] transition-colors"
              >
                <X className="w-4 h-4 text-[#2C302E]/50" />
              </button>
            </div>

            <div ref={listRef} className="flex-1 overflow-y-auto px-4 py-4 space-y-3 min-h-[180px]">
              {messages.length === 0 && (
                <div className="rounded-2xl bg-[#EFEBE4]/70 px-4 py-3 text-sm text-[#2C302E]/70">
                  Ask about deposits, custom orders, shipping, or pieces in the shop.
                </div>
              )}
              {messages.map((m) => (
                <div
                  key={m.id}
                  className={`max-w-[92%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed ${
                    m.role === 'user'
                      ? 'ml-auto bg-[#2C302E] text-[#FDFBF7]'
                      : 'mr-auto bg-[#EFEBE4]/80 text-[#2C302E]'
                  }`}
                >
                  {m.content}
                </div>
              ))}
              {loading && (
                <div className="mr-auto inline-flex items-center gap-2 rounded-2xl bg-[#EFEBE4]/80 px-3.5 py-2.5 text-xs font-medium text-[#2C302E]/60">
                  <LoadingSpinner size="sm" />
                  Thinking…
                </div>
              )}
            </div>

            {lastSources && lastSources.length > 0 && (
              <div className="border-t border-[#EFEBE4] px-4 py-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setSourcesOpen((v) => !v)}
                  className="w-full flex items-center justify-between text-[10px] uppercase tracking-widest font-bold text-[#2C302E]/45"
                >
                  Sources ({lastSources.length})
                  {sourcesOpen ? (
                    <ChevronUp className="w-3.5 h-3.5" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5" />
                  )}
                </button>
                {sourcesOpen && (
                  <ul className="mt-2 space-y-2 max-h-28 overflow-y-auto">
                    {lastSources.map((s, i) => (
                      <li
                        key={`${s.title}-${i}`}
                        className="rounded-xl bg-[#EFEBE4]/50 px-3 py-2 text-[11px] text-[#2C302E]/70"
                      >
                        <p className="font-semibold text-[#2C302E]">{s.title}</p>
                        {s.snippet ? <p className="mt-0.5 line-clamp-2">{s.snippet}</p> : null}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            <form
              className="border-t border-[#EFEBE4] p-3 flex items-end gap-2 shrink-0"
              onSubmit={(e) => {
                e.preventDefault();
                void ask();
              }}
            >
              <textarea
                rows={2}
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    void ask();
                  }
                }}
                placeholder="Ask about orders, deposits, shipping…"
                className="flex-1 resize-none rounded-2xl border border-[#EFEBE4] bg-white px-3.5 py-2.5 text-sm outline-none focus:border-[#D4A373]"
              />
              <button
                type="submit"
                disabled={loading || !question.trim()}
                aria-label="Send"
                className="shrink-0 w-11 h-11 rounded-full bg-[#B85D43] text-white flex items-center justify-center disabled:opacity-50 hover:bg-[#2C302E] transition-colors"
              >
                {loading ? (
                  <LoadingSpinner size="sm" className="text-white" />
                ) : (
                  <Send className="w-4 h-4" />
                )}
              </button>
            </form>
          </div>
        )}

        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="flex items-center gap-2 rounded-full bg-[#2C302E] text-white px-5 py-3.5 text-[10px] uppercase tracking-widest font-bold shadow-md hover:bg-[#B85D43] transition-colors"
          aria-expanded={open}
          aria-label={open ? 'Close Ask Keku' : 'Open Ask Keku'}
        >
          <MessageCircleQuestion className="w-4 h-4" />
          Ask Keku
        </button>
      </div>
    </div>
  );
};
