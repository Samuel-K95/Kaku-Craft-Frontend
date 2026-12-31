'use client';

import React, { useEffect, useState } from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { LoadingSpinner } from '@/components/ui/LoadingSpinner';
import { api, normalizeError } from '@/lib/api';
import { toast } from '@/lib/toast';

export type ProductDeleteIntent =
  | { kind: 'single'; id: string; slug: string; name: string }
  | { kind: 'selected'; ids: number[]; names: string[] }
  | { kind: 'all' };

type DeleteRequestResponse = {
  request_id: string;
  email: string;
  expires_in_minutes: number;
  product_count: number;
  all: boolean;
  detail: string;
};

type DeleteConfirmResponse = {
  deleted: number;
  ids: number[];
  all: boolean;
};

interface ProductDeleteDialogProps {
  open: boolean;
  intent: ProductDeleteIntent | null;
  onCancel: () => void;
  onDeleted: (result: DeleteConfirmResponse) => void;
}

function intentPayload(intent: ProductDeleteIntent) {
  if (intent.kind === 'all') return { all: true };
  if (intent.kind === 'single') return { slugs: [intent.slug] };
  return { ids: intent.ids };
}

function intentTitle(intent: ProductDeleteIntent) {
  if (intent.kind === 'all') return 'Delete all products';
  if (intent.kind === 'single') return 'Delete product';
  return 'Delete selected products';
}

function intentMessage(intent: ProductDeleteIntent) {
  if (intent.kind === 'all') {
    return 'This will permanently delete every product in the catalog. Past orders keep the product name, but the catalog items will be gone.';
  }
  if (intent.kind === 'single') {
    return `This will permanently delete "${intent.name}" from the catalog.`;
  }
  const count = intent.ids.length;
  return `This will permanently delete ${count === 1 ? 'the selected product' : `${count} selected products`} from the catalog.`;
}

export const ProductDeleteDialog: React.FC<ProductDeleteDialogProps> = ({
  open,
  intent,
  onCancel,
  onDeleted,
}) => {
  const [step, setStep] = useState<'confirm' | 'code'>('confirm');
  const [code, setCode] = useState('');
  const [requestId, setRequestId] = useState('');
  const [maskedEmail, setMaskedEmail] = useState('');
  const [expiresIn, setExpiresIn] = useState(15);
  const [productCount, setProductCount] = useState(0);
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [resending, setResending] = useState(false);

  useEffect(() => {
    if (!open) return;
    setStep('confirm');
    setCode('');
    setRequestId('');
    setMaskedEmail('');
    setExpiresIn(15);
    setProductCount(0);
    setError('');
    setSending(false);
    setConfirming(false);
    setResending(false);
  }, [open, intent]);

  const sendCode = async () => {
    if (!intent) return;
    setSending(true);
    setError('');
    try {
      const data = await api.post<DeleteRequestResponse>(
        '/products/items/delete/request/',
        intentPayload(intent)
      );
      setRequestId(data.request_id);
      setMaskedEmail(data.email);
      setExpiresIn(data.expires_in_minutes || 15);
      setProductCount(data.product_count || 0);
      setStep('code');
      toast.success(`We sent a 6-digit code to ${data.email}.`, 'Check your email');
    } catch (err) {
      const message = normalizeError(err);
      setError(message);
      toast.error(message, 'Couldn’t send code');
    } finally {
      setSending(false);
    }
  };

  const resendCode = async () => {
    if (!requestId) return;
    setResending(true);
    setError('');
    try {
      const data = await api.post<{ detail?: string; email?: string }>(
        '/products/items/delete/resend/',
        { request_id: requestId }
      );
      if (data.email) setMaskedEmail(data.email);
      setCode('');
      toast.success(data.detail || 'A new verification code was sent.', 'Check your email');
    } catch (err) {
      const message = normalizeError(err);
      setError(message);
      toast.error(message, 'Couldn’t resend code');
    } finally {
      setResending(false);
    }
  };

  const confirmDelete = async () => {
    const digits = code.replace(/\D/g, '');
    if (digits.length !== 6) {
      setError('Enter the 6-digit code from your email.');
      return;
    }
    setConfirming(true);
    setError('');
    try {
      const data = await api.post<DeleteConfirmResponse>('/products/items/delete/confirm/', {
        request_id: requestId,
        code: digits,
      });
      onDeleted(data);
    } catch (err) {
      const message = normalizeError(err);
      setError(message);
      toast.error(message, 'Couldn’t delete');
    } finally {
      setConfirming(false);
    }
  };

  if (!intent) return null;

  const names =
    intent.kind === 'single'
      ? [intent.name]
      : intent.kind === 'selected'
        ? intent.names
        : [];

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onCancel()}>
      <DialogContent showCloseButton={!sending && !confirming && !resending}>
        <DialogHeader>
          <DialogTitle>{step === 'confirm' ? intentTitle(intent) : 'Enter your code'}</DialogTitle>
          <DialogDescription>
            {step === 'confirm'
              ? intentMessage(intent)
              : `We sent a 6-digit code to ${maskedEmail || 'your email'}. Enter it below to confirm this deletion.`}
          </DialogDescription>
        </DialogHeader>

        {error && (
          <div className="rounded-2xl bg-[#B85D43]/10 border border-[#B85D43]/20 px-4 py-3 text-xs font-medium text-[#B85D43]">
            {error}
          </div>
        )}

        {step === 'confirm' ? (
          <div className="space-y-3">
            {names.length > 0 && (
              <ul className="max-h-36 overflow-y-auto rounded-2xl border border-[#EFEBE4] bg-[#EFEBE4]/40 px-4 py-3 text-sm text-[#2C302E] space-y-1">
                {names.slice(0, 8).map((name) => (
                  <li key={name}>{name}</li>
                ))}
                {names.length > 8 && <li>and {names.length - 8} more</li>}
              </ul>
            )}
            <p className="text-xs font-medium text-[#2C302E]/60">
              After you confirm, we will email a verification code to the account requesting this deletion.
              The products stay in the catalog until that code is entered.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            <p className="text-xs font-medium text-[#2C302E]/60">
              {productCount === 1 ? '1 product' : `${productCount} products`} will be deleted after the code is confirmed.
              The code expires in {expiresIn} minutes.
            </p>
            <label
              htmlFor="product-delete-code"
              className="text-[10px] uppercase tracking-[0.2em] font-bold text-[#2C302E]"
            >
              6-digit code
            </label>
            <input
              id="product-delete-code"
              name="one-time-code"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9]{6}"
              maxLength={6}
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
              placeholder="000000"
              className="w-full bg-[#FDFBF7] border border-[#EFEBE4] rounded-2xl px-5 py-3.5 text-center font-mono text-2xl tracking-[0.4em] outline-none focus:border-[#B85D43]/40 transition-colors"
            />
          </div>
        )}

        <DialogFooter>
          <button
            type="button"
            onClick={onCancel}
            disabled={sending || confirming || resending}
            className="inline-flex items-center justify-center rounded-full border border-[#2C302E]/10 px-5 py-3 text-[10px] font-bold uppercase tracking-widest text-[#2C302E] hover:bg-[#EFEBE4] disabled:opacity-50"
          >
            Cancel
          </button>
          {step === 'confirm' ? (
            <button
              type="button"
              onClick={() => void sendCode()}
              disabled={sending}
              className="inline-flex items-center justify-center gap-2 rounded-full bg-[#B85D43] px-5 py-3 text-[10px] font-bold uppercase tracking-widest text-white hover:bg-[#9c4d37] disabled:opacity-50"
            >
              {sending ? <LoadingSpinner size="sm" className="text-white" /> : null}
              {sending ? 'Sending code' : 'Send verification code'}
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={() => void resendCode()}
                disabled={resending || confirming}
                className="inline-flex items-center justify-center gap-2 rounded-full border border-[#2C302E]/10 px-5 py-3 text-[10px] font-bold uppercase tracking-widest text-[#2C302E] hover:bg-[#EFEBE4] disabled:opacity-50"
              >
                {resending ? <LoadingSpinner size="sm" /> : null}
                {resending ? 'Sending' : 'Resend code'}
              </button>
              <button
                type="button"
                onClick={() => void confirmDelete()}
                disabled={confirming || code.length !== 6}
                className="inline-flex items-center justify-center gap-2 rounded-full bg-[#B85D43] px-5 py-3 text-[10px] font-bold uppercase tracking-widest text-white hover:bg-[#9c4d37] disabled:opacity-50"
              >
                {confirming ? <LoadingSpinner size="sm" className="text-white" /> : null}
                {confirming ? 'Deleting' : 'Confirm deletion'}
              </button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
