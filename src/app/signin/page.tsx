'use client';

import React, { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowLeft, LogIn } from 'lucide-react';
import dynamic from 'next/dynamic';
import { useAuth } from '@/context/AuthContext';
import { LoadingSpinner, LoadingState } from '@/components/ui/LoadingSpinner';
import { canAccessExpertDesk, isAdminUser, isExpertUser } from '@/lib/roles';
import { toast } from '@/lib/toast';

const SeededAccountsCard =
  process.env.NODE_ENV === 'development'
    ? dynamic(
        () =>
          import('@/components/auth/SeededAccountsCard').then((m) => m.SeededAccountsCard),
        { ssr: false }
      )
    : null;

function safeNextPath(raw: string | null): string | null {
  if (!raw || !raw.startsWith('/') || raw.startsWith('//')) return null;
  return raw;
}

function SignInForm() {
  const { login, isAuthenticated, isLoading: authLoading, user } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = safeNextPath(searchParams.get('next'));
  const returningToCheckout = nextPath === '/checkout' || nextPath?.startsWith('/checkout?');
  const registerHref = nextPath
    ? `/register?next=${encodeURIComponent(nextPath)}`
    : '/register';
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [needsVerification, setNeedsVerification] = useState(false);
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);

  useEffect(() => {
    if (authLoading || !isAuthenticated || !user) return;
    const next = safeNextPath(searchParams.get('next'));
    const roleDefault = isAdminUser(user)
      ? '/admin'
      : isExpertUser(user)
        ? '/expert'
        : '/';
    if (next) {
      const needsAdmin = next.startsWith('/admin');
      const needsExpert = next.startsWith('/expert');
      if (needsAdmin && !isAdminUser(user)) {
        router.replace(roleDefault);
        return;
      }
      if (needsExpert && !canAccessExpertDesk(user)) {
        router.replace(roleDefault);
        return;
      }
      router.replace(next);
      return;
    }
    router.replace(roleDefault);
  }, [authLoading, isAuthenticated, user, router, searchParams]);

  const handleSelectAccount = (selectedEmail: string, selectedPassword: string) => {
    setEmail(selectedEmail);
    setPassword(selectedPassword);
    setError('');
    setNeedsVerification(false);
  };

  const handleResend = async () => {
    if (!email.trim()) return;
    setResending(true);
    try {
      const res = await fetch('/api/auth/resend-verification', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim() }),
      });
      const data = (await res.json().catch(() => ({}))) as { detail?: string };
      toast.success(
        typeof data.detail === 'string'
          ? data.detail
          : 'If that account needs verification, a new link was sent.',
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
    setError('');
    setNeedsVerification(false);
    setLoading(true);
    const result = await login(email, password);
    setLoading(false);
    if (!result.ok) {
      setError(result.error);
      if (result.code === 'email_not_verified') {
        setNeedsVerification(true);
        toast.info('Verify your email to continue.', 'Almost there');
      } else {
        toast.error(result.error, 'Sign in failed');
      }
      return;
    }
    toast.success('Welcome back to the studio.', 'Signed in');
    const next = safeNextPath(searchParams.get('next'));
    const roleDefault = isAdminUser(result.user)
      ? '/admin'
      : isExpertUser(result.user)
        ? '/expert'
        : '/';

    if (next) {
      const needsAdmin = next.startsWith('/admin');
      const needsExpert = next.startsWith('/expert');
      if (needsAdmin && !isAdminUser(result.user)) {
        router.push(roleDefault);
        return;
      }
      if (needsExpert && !canAccessExpertDesk(result.user)) {
        router.push(roleDefault);
        return;
      }
      router.push(next);
      return;
    }
    router.push(roleDefault);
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

      <div className="text-center mb-8 space-y-2">
        <div className="inline-flex items-center text-[10px] uppercase font-bold tracking-[0.3em] text-[#D4A373] bg-[#EFEBE4]/80 px-5 py-2 rounded-full border border-[#EFEBE4]">
          Welcome Back
        </div>
        <h1 className="font-serif text-4xl sm:text-5xl text-[#2C302E]">
          Sign <span className="italic font-normal text-[#B85D43]">In.</span>
        </h1>
        <p className="text-sm font-medium text-[#2C302E]/60">
          {returningToCheckout
            ? "Sign in to place your order. Your cart is saved — we'll return you to checkout."
            : 'Access your orders, custom requests, and account.'}
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="space-y-5 bg-[#EFEBE4]/80 backdrop-blur-md p-8 sm:p-10 rounded-[36px] border border-[#EFEBE4] shadow-sm"
      >
        {error && (
          <div className="rounded-2xl bg-[#B85D43]/10 border border-[#B85D43]/20 px-4 py-3 text-xs font-medium text-[#B85D43] space-y-2">
            <p>{error}</p>
            {needsVerification && (
              <button
                type="button"
                onClick={() => void handleResend()}
                disabled={resending}
                className="underline underline-offset-2 font-semibold hover:opacity-80 disabled:opacity-50"
              >
                {resending ? 'Sending…' : 'Resend verification email'}
              </button>
            )}
          </div>
        )}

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

        <div className="space-y-2">
          <div className="flex items-center justify-between gap-3">
            <label className="text-[10px] uppercase tracking-[0.2em] font-bold text-[#2C302E]">
              Password
            </label>
            <Link
              href="/forgot-password"
              className="text-[10px] uppercase tracking-widest font-bold text-[#B85D43] hover:opacity-80"
            >
              Forgot password?
            </Link>
          </div>
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••••"
            required
            className="w-full bg-[#FDFBF7]/60 border border-[#EFEBE4] rounded-2xl px-5 py-3.5 text-sm outline-none focus:border-[#B85D43]/40 transition-colors"
          />
        </div>

        <button
          type="submit"
          disabled={loading}
          className="w-full mt-2 inline-flex items-center justify-center gap-2 bg-[#2C302E] text-[#FDFBF7] py-4 rounded-2xl font-serif text-sm tracking-wide hover:bg-[#B85D43] transition-colors disabled:opacity-50"
        >
          {loading ? (
            <LoadingSpinner size="sm" className="text-[#FDFBF7]" />
          ) : (
            <LogIn className="w-4 h-4" />
          )}
          {loading ? 'Signing in…' : 'Sign In'}
        </button>
      </form>

      <p className="mt-8 text-center text-xs font-medium text-[#2C302E]/60">
        Don&apos;t have an account?{' '}
        <Link
          href={registerHref}
          className="text-[#B85D43] underline underline-offset-4 font-semibold hover:opacity-80"
        >
          Create one
        </Link>
      </p>

      {SeededAccountsCard && (
        <SeededAccountsCard onSelectAccount={handleSelectAccount} selectedEmail={email} />
      )}
    </div>
  );
}

export default function SignInPage() {
  return (
    <main className="relative min-h-screen w-full py-12 px-4 md:px-12 flex flex-col justify-center items-center text-[#2C302E]">
      <Suspense fallback={<LoadingState label="Loading" />}>
        <SignInForm />
      </Suspense>
    </main>
  );
}
