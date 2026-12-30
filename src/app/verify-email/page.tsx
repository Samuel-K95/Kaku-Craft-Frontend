'use client';

import React, { Suspense, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowLeft, CheckCircle2, Mail } from 'lucide-react';
import { LoadingSpinner, LoadingState } from '@/components/ui/LoadingSpinner';
import { toast } from '@/lib/toast';

function safeNextPath(raw: string | null): string | null {
  if (!raw || !raw.startsWith('/') || raw.startsWith('//')) return null;
  return raw;
}

function VerifyEmailContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = safeNextPath(searchParams.get('next'));
  const initialEmail = searchParams.get('email')?.trim() || '';
  const signInHref = useMemo(() => {
    const params = new URLSearchParams();
    if (initialEmail) params.set('email', initialEmail);
    if (nextPath) params.set('next', nextPath);
    const query = params.toString();
    return query ? `/signin?${query}` : '/signin';
  }, [initialEmail, nextPath]);

  const [email, setEmail] = useState(initialEmail);
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const [verified, setVerified] = useState(false);

  const handleResend = async () => {
    const target = email.trim();
    if (!target) {
      setError('Enter the email you used to create the account.');
      return;
    }
    setResending(true);
    setError('');
    try {
      const res = await fetch('/api/auth/resend-verification', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: target }),
      });
      const data = (await res.json().catch(() => ({}))) as { detail?: string };
      toast.success(
        typeof data.detail === 'string'
          ? data.detail
          : 'If that account needs verification, a new code was sent.',
        'Check your inbox'
      );
    } catch {
      toast.error('Could not resend verification email.', 'Try again');
    } finally {
      setResending(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const target = email.trim();
    const digits = code.replace(/\D/g, '');
    if (!target) {
      setError('Enter the email you used to create the account.');
      return;
    }
    if (digits.length !== 6) {
      setError('Enter the 6-digit code from your email.');
      return;
    }
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/auth/verify-email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: target, code: digits }),
      });
      const data = (await res.json().catch(() => ({}))) as { detail?: string };
      if (!res.ok) {
        const message =
          typeof data.detail === 'string'
            ? data.detail
            : 'Invalid or expired verification code.';
        setError(message);
        toast.error(message, 'Couldn’t verify');
        return;
      }
      setVerified(true);
      toast.success('Your email is verified.', 'You’re in');
      router.push(signInHref);
    } catch {
      setError('Something went wrong while verifying.');
      toast.error('Something went wrong while verifying.', 'Try again');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="w-full max-w-lg mx-auto relative z-10">
      <div className="mb-6 flex items-center justify-between">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-xs font-semibold tracking-wider uppercase text-[#2C302E]/60 hover:text-[#B85D43] transition-colors group"
        >
          <ArrowLeft className="w-3.5 h-3.5 transition-transform group-hover:-translate-x-1" />
          Back to Studio
        </Link>
        <span className="font-serif italic text-sm text-[#D4A373]">Keku Craft</span>
      </div>

      <div className="text-center mb-8 space-y-3">
        <div className="mx-auto w-14 h-14 rounded-full bg-[#EFEBE4] border border-[#EFEBE4] flex items-center justify-center text-[#B85D43]">
          {verified ? (
            <CheckCircle2 className="w-7 h-7 text-[#52796F]" />
          ) : (
            <Mail className="w-6 h-6" />
          )}
        </div>
        <h1 className="font-serif text-4xl sm:text-5xl text-[#2C302E]">
          {verified ? (
            <>
              Email <span className="italic font-normal text-[#B85D43]">verified.</span>
            </>
          ) : (
            <>
              Enter <span className="italic font-normal text-[#B85D43]">your code.</span>
            </>
          )}
        </h1>
        <p className="text-sm font-medium text-[#2C302E]/60 max-w-md mx-auto">
          {verified
            ? 'Your account is active. Sign in to continue.'
            : 'We sent a 6-digit code to your email. Enter it below to activate your account.'}
        </p>
      </div>

      {verified ? (
        <div className="bg-[#EFEBE4]/80 backdrop-blur-md p-8 sm:p-10 rounded-[36px] border border-[#EFEBE4] shadow-sm">
          <Link
            href={signInHref}
            className="w-full inline-flex items-center justify-center gap-2 bg-[#2C302E] text-[#FDFBF7] py-4 rounded-2xl font-serif text-sm tracking-wide hover:bg-[#B85D43] transition-colors"
          >
            Sign in
          </Link>
        </div>
      ) : (
        <form
          onSubmit={handleSubmit}
          method="post"
          className="space-y-5 bg-[#EFEBE4]/80 backdrop-blur-md p-8 sm:p-10 rounded-[36px] border border-[#EFEBE4] shadow-sm"
        >
          {error && (
            <div className="rounded-2xl bg-[#B85D43]/10 border border-[#B85D43]/20 px-4 py-3 text-xs font-medium text-[#B85D43]">
              {error}
            </div>
          )}

          <div className="space-y-2">
            <label
              htmlFor="verify-email"
              className="text-[10px] uppercase tracking-[0.2em] font-bold text-[#2C302E]"
            >
              Email
            </label>
            <input
              id="verify-email"
              name="email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="e.g. sara@example.com"
              required
              autoComplete="email"
              className="w-full bg-[#FDFBF7]/60 border border-[#EFEBE4] rounded-2xl px-5 py-3.5 text-sm outline-none focus:border-[#B85D43]/40 transition-colors"
            />
          </div>

          <div className="space-y-2">
            <label
              htmlFor="verify-code"
              className="text-[10px] uppercase tracking-[0.2em] font-bold text-[#2C302E]"
            >
              6-digit code
            </label>
            <input
              id="verify-code"
              name="one-time-code"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9]{6}"
              maxLength={6}
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
              placeholder="000000"
              required
              className="w-full bg-[#FDFBF7]/60 border border-[#EFEBE4] rounded-2xl px-5 py-3.5 text-center font-mono text-2xl tracking-[0.4em] outline-none focus:border-[#B85D43]/40 transition-colors"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full mt-2 inline-flex items-center justify-center gap-2 bg-[#2C302E] text-[#FDFBF7] py-4 rounded-2xl font-serif text-sm tracking-wide hover:bg-[#B85D43] transition-colors disabled:opacity-50"
          >
            {loading ? <LoadingSpinner size="sm" className="text-[#FDFBF7]" /> : null}
            {loading ? 'Verifying…' : 'Verify email'}
          </button>

          <button
            type="button"
            onClick={() => void handleResend()}
            disabled={resending}
            className="w-full inline-flex items-center justify-center gap-2 border border-[#2C302E]/15 bg-[#FDFBF7] text-[#2C302E] py-4 rounded-2xl font-serif text-sm tracking-wide hover:border-[#B85D43]/40 transition-colors disabled:opacity-50"
          >
            {resending ? <LoadingSpinner size="sm" /> : null}
            {resending ? 'Sending…' : 'Resend code'}
          </button>
        </form>
      )}
    </div>
  );
}

export default function VerifyEmailPage() {
  return (
    <main className="relative min-h-screen w-full py-12 px-4 md:px-12 flex flex-col justify-center items-center text-[#2C302E]">
      <Suspense fallback={<LoadingState label="Loading" />}>
        <VerifyEmailContent />
      </Suspense>
    </main>
  );
}
