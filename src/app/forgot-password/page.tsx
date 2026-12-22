'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Mail } from 'lucide-react';
import { LoadingSpinner } from '@/components/ui/LoadingSpinner';
import { toast } from '@/lib/toast';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await fetch('/api/auth/password-reset', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim() }),
      });
      const data = (await res.json().catch(() => ({}))) as { detail?: string };
      if (!res.ok) {
        toast.error(
          typeof data.detail === 'string' ? data.detail : 'Could not start password reset.',
          'Try again'
        );
        return;
      }
      setSent(true);
      toast.success(
        typeof data.detail === 'string'
          ? data.detail
          : 'If an account exists, a reset link was sent.',
        'Check your inbox'
      );
    } catch {
      toast.error('Could not start password reset.', 'Try again');
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="relative min-h-screen w-full py-12 px-4 md:px-12 flex flex-col justify-center items-center text-[#2C302E]">
      <div className="w-full max-w-lg mx-auto relative z-10">
        <div className="mb-6 flex items-center justify-between">
          <Link
            href="/signin"
            className="inline-flex items-center gap-1.5 text-xs font-semibold tracking-wider uppercase text-[#2C302E]/60 hover:text-[#B85D43] transition-colors group"
          >
            <ArrowLeft className="w-3.5 h-3.5 transition-transform group-hover:-translate-x-1" />
            Back to sign in
          </Link>
          <span className="font-serif italic text-sm text-[#D4A373]">Keku Craft</span>
        </div>

        <div className="text-center mb-8 space-y-2">
          <div className="inline-flex items-center text-[10px] uppercase font-bold tracking-[0.3em] text-[#D4A373] bg-[#EFEBE4]/80 px-5 py-2 rounded-full border border-[#EFEBE4]">
            Account recovery
          </div>
          <h1 className="font-serif text-4xl sm:text-5xl text-[#2C302E]">
            Reset <span className="italic font-normal text-[#B85D43]">password.</span>
          </h1>
          <p className="text-sm font-medium text-[#2C302E]/60">
            {sent
              ? 'If that email is registered, you’ll receive a reset link shortly.'
              : 'Enter your account email and we’ll send a secure reset link.'}
          </p>
        </div>

        {sent ? (
          <div className="space-y-4 bg-[#EFEBE4]/80 backdrop-blur-md p-8 sm:p-10 rounded-[36px] border border-[#EFEBE4] shadow-sm">
            <div className="flex items-start gap-3 text-sm text-[#2C302E]/70">
              <Mail className="w-5 h-5 text-[#B85D43] shrink-0 mt-0.5" />
              <p>
                Sent to <span className="font-semibold text-[#2C302E]">{email.trim()}</span>.
                The link expires in one hour.
              </p>
            </div>
            <Link
              href="/signin"
              className="w-full inline-flex items-center justify-center gap-2 bg-[#2C302E] text-[#FDFBF7] py-4 rounded-2xl font-serif text-sm tracking-wide hover:bg-[#B85D43] transition-colors"
            >
              Return to sign in
            </Link>
          </div>
        ) : (
          <form
            onSubmit={handleSubmit}
            className="space-y-5 bg-[#EFEBE4]/80 backdrop-blur-md p-8 sm:p-10 rounded-[36px] border border-[#EFEBE4] shadow-sm"
          >
            <div className="space-y-2">
              <label className="text-[10px] uppercase tracking-[0.2em] font-bold text-[#2C302E]">
                Email
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="e.g. you@example.com"
                required
                className="w-full bg-[#FDFBF7]/60 border border-[#EFEBE4] rounded-2xl px-5 py-3.5 text-sm outline-none focus:border-[#B85D43]/40 transition-colors"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full inline-flex items-center justify-center gap-2 bg-[#2C302E] text-[#FDFBF7] py-4 rounded-2xl font-serif text-sm tracking-wide hover:bg-[#B85D43] transition-colors disabled:opacity-50"
            >
              {loading ? <LoadingSpinner size="sm" className="text-[#FDFBF7]" /> : null}
              {loading ? 'Sending…' : 'Send reset link'}
            </button>
          </form>
        )}
      </div>
    </main>
  );
}
