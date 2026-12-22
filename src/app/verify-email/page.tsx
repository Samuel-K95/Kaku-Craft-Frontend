'use client';

import React, { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { ArrowLeft, CheckCircle2, MailWarning } from 'lucide-react';
import { LoadingSpinner, LoadingState } from '@/components/ui/LoadingSpinner';
import { toast } from '@/lib/toast';

function VerifyEmailContent() {
  const searchParams = useSearchParams();
  const token = searchParams.get('token')?.trim() || '';
  const [status, setStatus] = useState<'loading' | 'ok' | 'error'>(
    token ? 'loading' : 'error'
  );
  const [message, setMessage] = useState(
    token ? 'Confirming your email…' : 'Missing verification token.'
  );

  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch('/api/auth/verify-email', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ token }),
        });
        const data = (await res.json().catch(() => ({}))) as { detail?: string };
        if (cancelled) return;
        if (!res.ok) {
          setStatus('error');
          setMessage(
            typeof data.detail === 'string'
              ? data.detail
              : 'Invalid or expired verification link.'
          );
          toast.error('Verification link is invalid or expired.', 'Couldn’t verify');
          return;
        }
        setStatus('ok');
        setMessage(
          typeof data.detail === 'string'
            ? data.detail
            : 'Email verified. You can sign in now.'
        );
        toast.success('Your email is verified.', 'You’re in');
      } catch {
        if (cancelled) return;
        setStatus('error');
        setMessage('Something went wrong while verifying.');
        toast.error('Something went wrong while verifying.', 'Try again');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [token]);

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
          {status === 'loading' ? (
            <LoadingSpinner size="md" />
          ) : status === 'ok' ? (
            <CheckCircle2 className="w-7 h-7 text-[#52796F]" />
          ) : (
            <MailWarning className="w-7 h-7" />
          )}
        </div>
        <h1 className="font-serif text-4xl sm:text-5xl text-[#2C302E]">
          {status === 'ok' ? (
            <>
              Email <span className="italic font-normal text-[#B85D43]">verified.</span>
            </>
          ) : status === 'loading' ? (
            <>
              Verifying <span className="italic font-normal text-[#B85D43]">email…</span>
            </>
          ) : (
            <>
              Link <span className="italic font-normal text-[#B85D43]">expired.</span>
            </>
          )}
        </h1>
        <p className="text-sm font-medium text-[#2C302E]/60 max-w-md mx-auto">{message}</p>
      </div>

      <div className="bg-[#EFEBE4]/80 backdrop-blur-md p-8 sm:p-10 rounded-[36px] border border-[#EFEBE4] shadow-sm space-y-3">
        <Link
          href="/signin"
          className="w-full inline-flex items-center justify-center gap-2 bg-[#2C302E] text-[#FDFBF7] py-4 rounded-2xl font-serif text-sm tracking-wide hover:bg-[#B85D43] transition-colors"
        >
          Sign in
        </Link>
        {status === 'error' && (
          <Link
            href="/register"
            className="w-full inline-flex items-center justify-center gap-2 border border-[#2C302E]/15 bg-[#FDFBF7] text-[#2C302E] py-4 rounded-2xl font-serif text-sm tracking-wide hover:border-[#B85D43]/40 transition-colors"
          >
            Create account
          </Link>
        )}
      </div>
    </div>
  );
}

export default function VerifyEmailPage() {
  return (
    <main className="relative min-h-screen w-full py-12 px-4 md:px-12 flex flex-col justify-center items-center text-[#2C302E]">
      <Suspense fallback={<LoadingState label="Verifying email" />}>
        <VerifyEmailContent />
      </Suspense>
    </main>
  );
}
