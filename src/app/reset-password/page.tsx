'use client';

import React, { Suspense, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowLeft, KeyRound } from 'lucide-react';
import { LoadingSpinner, LoadingState } from '@/components/ui/LoadingSpinner';
import { toast } from '@/lib/toast';

function ResetPasswordForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const token = searchParams.get('token')?.trim() || '';
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!token) {
      setError('Missing reset token. Request a new link from forgot password.');
      return;
    }
    if (password !== confirm) {
      setError('Passwords do not match.');
      return;
    }
    if (password.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }
    setLoading(true);
    try {
      const res = await fetch('/api/auth/password-reset/confirm', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, new_password: password }),
      });
      const data = (await res.json().catch(() => ({}))) as { detail?: string };
      if (!res.ok) {
        const msg =
          typeof data.detail === 'string'
            ? data.detail
            : 'Invalid or expired reset link.';
        setError(msg);
        toast.error(msg, 'Couldn’t reset');
        return;
      }
      toast.success('Password updated. You can sign in now.', 'Done');
      router.push('/signin');
    } catch {
      setError('Something went wrong. Try again.');
      toast.error('Something went wrong.', 'Try again');
    } finally {
      setLoading(false);
    }
  };

  return (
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
          New password
        </div>
        <h1 className="font-serif text-4xl sm:text-5xl text-[#2C302E]">
          Choose a <span className="italic font-normal text-[#B85D43]">password.</span>
        </h1>
        <p className="text-sm font-medium text-[#2C302E]/60">
          {token
            ? 'Pick a new password for your Keku Craft account.'
            : 'This page needs a valid reset link from your email.'}
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="space-y-5 bg-[#EFEBE4]/80 backdrop-blur-md p-8 sm:p-10 rounded-[36px] border border-[#EFEBE4] shadow-sm"
      >
        {error && (
          <div className="rounded-2xl bg-[#B85D43]/10 border border-[#B85D43]/20 px-4 py-3 text-xs font-medium text-[#B85D43]">
            {error}
          </div>
        )}

        {!token && (
          <Link
            href="/forgot-password"
            className="block text-center text-xs font-semibold text-[#B85D43] underline underline-offset-4"
          >
            Request a new reset link
          </Link>
        )}

        <div className="space-y-2">
          <label className="text-[10px] uppercase tracking-[0.2em] font-bold text-[#2C302E]">
            New password
          </label>
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••••"
            required
            minLength={8}
            disabled={!token}
            className="w-full bg-[#FDFBF7]/60 border border-[#EFEBE4] rounded-2xl px-5 py-3.5 text-sm outline-none focus:border-[#B85D43]/40 transition-colors disabled:opacity-50"
          />
        </div>

        <div className="space-y-2">
          <label className="text-[10px] uppercase tracking-[0.2em] font-bold text-[#2C302E]">
            Confirm password
          </label>
          <input
            type="password"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            placeholder="••••••••"
            required
            minLength={8}
            disabled={!token}
            className="w-full bg-[#FDFBF7]/60 border border-[#EFEBE4] rounded-2xl px-5 py-3.5 text-sm outline-none focus:border-[#B85D43]/40 transition-colors disabled:opacity-50"
          />
        </div>

        <button
          type="submit"
          disabled={loading || !token}
          className="w-full mt-2 inline-flex items-center justify-center gap-2 bg-[#2C302E] text-[#FDFBF7] py-4 rounded-2xl font-serif text-sm tracking-wide hover:bg-[#B85D43] transition-colors disabled:opacity-50"
        >
          {loading ? (
            <LoadingSpinner size="sm" className="text-[#FDFBF7]" />
          ) : (
            <KeyRound className="w-4 h-4" />
          )}
          {loading ? 'Saving…' : 'Update password'}
        </button>
      </form>
    </div>
  );
}

export default function ResetPasswordPage() {
  return (
    <main className="relative min-h-screen w-full py-12 px-4 md:px-12 flex flex-col justify-center items-center text-[#2C302E]">
      <Suspense fallback={<LoadingState label="Loading" />}>
        <ResetPasswordForm />
      </Suspense>
    </main>
  );
}
