'use client';

import React, { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowLeft, Mail, UserPlus } from 'lucide-react';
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

function RegisterForm() {
  const { register, isAuthenticated, isLoading: authLoading, user } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = safeNextPath(searchParams.get('next'));
  const returningToCheckout = nextPath === '/checkout' || nextPath?.startsWith('/checkout?');
  const signInHref = nextPath
    ? `/signin?next=${encodeURIComponent(nextPath)}`
    : '/signin';
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [pendingEmail, setPendingEmail] = useState<string | null>(null);
  const [resending, setResending] = useState(false);

  useEffect(() => {
    if (authLoading || !isAuthenticated || !user) return;
    const roleDefault = isAdminUser(user)
      ? '/admin'
      : isExpertUser(user)
        ? '/expert'
        : '/';
    if (nextPath) {
      const needsAdmin = nextPath.startsWith('/admin');
      const needsExpert = nextPath.startsWith('/expert');
      if (needsAdmin && !isAdminUser(user)) {
        router.replace(roleDefault);
        return;
      }
      if (needsExpert && !canAccessExpertDesk(user)) {
        router.replace(roleDefault);
        return;
      }
      router.replace(nextPath);
      return;
    }
    router.replace(roleDefault);
  }, [authLoading, isAuthenticated, user, router, nextPath]);

  const handleResend = async () => {
    if (!pendingEmail) return;
    setResending(true);
    try {
      const res = await fetch('/api/auth/resend-verification', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: pendingEmail }),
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
    if (password !== confirm) {
      setError('Passwords do not match.');
      toast.error('Passwords do not match.', 'Check your details');
      return;
    }
    setLoading(true);
    const result = await register({ fullName, email, password });
    setLoading(false);
    if (!result.ok) {
      setError(result.error);
      toast.error(result.error, 'Couldn’t create account');
      return;
    }
    if ('needsVerification' in result && result.needsVerification) {
      setPendingEmail(result.email);
      toast.success('Check your inbox to verify your email.', 'Account created');
      return;
    }
    if (!('user' in result) || !result.user) return;
    toast.success('Your studio account is ready.', 'Welcome');
    const roleDefault = isAdminUser(result.user)
      ? '/admin'
      : isExpertUser(result.user)
        ? '/expert'
        : '/';
    if (nextPath) {
      const needsAdmin = nextPath.startsWith('/admin');
      const needsExpert = nextPath.startsWith('/expert');
      if (needsAdmin && !isAdminUser(result.user)) {
        router.push(roleDefault);
        return;
      }
      if (needsExpert && !canAccessExpertDesk(result.user)) {
        router.push(roleDefault);
        return;
      }
      router.push(nextPath);
      return;
    }
    router.push(roleDefault);
  };

  if (pendingEmail) {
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
            <Mail className="w-6 h-6" />
          </div>
          <h1 className="font-serif text-4xl sm:text-5xl text-[#2C302E]">
            Check <span className="italic font-normal text-[#B85D43]">your email.</span>
          </h1>
          <p className="text-sm font-medium text-[#2C302E]/60 max-w-md mx-auto">
            We sent a verification link to{' '}
            <span className="text-[#2C302E] font-semibold">{pendingEmail}</span>. Open it
            to activate your account, then sign in.
          </p>
        </div>

        <div className="space-y-4 bg-[#EFEBE4]/80 backdrop-blur-md p-8 sm:p-10 rounded-[36px] border border-[#EFEBE4] shadow-sm">
          <button
            type="button"
            onClick={() => void handleResend()}
            disabled={resending}
            className="w-full inline-flex items-center justify-center gap-2 border border-[#2C302E]/15 bg-[#FDFBF7] text-[#2C302E] py-4 rounded-2xl font-serif text-sm tracking-wide hover:border-[#B85D43]/40 transition-colors disabled:opacity-50"
          >
            {resending ? <LoadingSpinner size="sm" /> : null}
            {resending ? 'Sending…' : 'Resend verification email'}
          </button>
          <Link
            href={signInHref}
            className="w-full inline-flex items-center justify-center gap-2 bg-[#2C302E] text-[#FDFBF7] py-4 rounded-2xl font-serif text-sm tracking-wide hover:bg-[#B85D43] transition-colors"
          >
            Go to sign in
          </Link>
        </div>
      </div>
    );
  }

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
          Join Keku Craft
        </div>
        <h1 className="font-serif text-4xl sm:text-5xl text-[#2C302E]">
          Create <span className="italic font-normal text-[#B85D43]">Account.</span>
        </h1>
        <p className="text-sm font-medium text-[#2C302E]/60">
          {returningToCheckout
            ? "Create an account to finish checkout. We'll email a verification link first."
            : 'Save orders, track making progress, and request custom pieces.'}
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

        <div className="space-y-2">
          <label className="text-[10px] uppercase tracking-[0.2em] font-bold text-[#2C302E]">
            Full Name
          </label>
          <input
            type="text"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            placeholder="e.g. Sara Tekle"
            required
            className="w-full bg-[#FDFBF7]/60 border border-[#EFEBE4] rounded-2xl px-5 py-3.5 text-sm outline-none focus:border-[#B85D43]/40 transition-colors"
          />
        </div>

        <div className="space-y-2">
          <label className="text-[10px] uppercase tracking-[0.2em] font-bold text-[#2C302E]">
            Email
          </label>
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="e.g. sara@example.com"
            required
            className="w-full bg-[#FDFBF7]/60 border border-[#EFEBE4] rounded-2xl px-5 py-3.5 text-sm outline-none focus:border-[#B85D43]/40 transition-colors"
          />
        </div>

        <div className="space-y-2">
          <label className="text-[10px] uppercase tracking-[0.2em] font-bold text-[#2C302E]">
            Password (min 8 characters)
          </label>
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••••"
            required
            minLength={8}
            className="w-full bg-[#FDFBF7]/60 border border-[#EFEBE4] rounded-2xl px-5 py-3.5 text-sm outline-none focus:border-[#B85D43]/40 transition-colors"
          />
        </div>

        <div className="space-y-2">
          <label className="text-[10px] uppercase tracking-[0.2em] font-bold text-[#2C302E]">
            Confirm Password
          </label>
          <input
            type="password"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            placeholder="••••••••"
            required
            minLength={8}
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
            <UserPlus className="w-4 h-4" />
          )}
          {loading ? 'Creating account…' : 'Create Account'}
        </button>
      </form>

      <p className="mt-8 text-center text-xs font-medium text-[#2C302E]/60">
        Already have an account?{' '}
        <Link
          href={signInHref}
          className="text-[#B85D43] underline underline-offset-4 font-semibold hover:opacity-80"
        >
          Sign in
        </Link>
      </p>

      {SeededAccountsCard && <SeededAccountsCard />}
    </div>
  );
}

export default function RegisterPage() {
  return (
    <main className="relative min-h-screen w-full py-12 px-4 md:px-12 flex flex-col justify-center items-center text-[#2C302E]">
      <Suspense fallback={<LoadingState label="Loading" />}>
        <RegisterForm />
      </Suspense>
    </main>
  );
}
