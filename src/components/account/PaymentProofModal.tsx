'use client';

import React from 'react';
import { Check, UploadCloud, X } from 'lucide-react';
import { PaymentMethodPicker } from '@/components/checkout/PaymentMethodPicker';
import { LoadingSpinner } from '@/components/ui/LoadingSpinner';
import { formatEtb } from '@/lib/money';
import type { PaymentMethodId } from '@/lib/payment-methods';

export function PaymentProofModal({
  orderLabel,
  orderRef,
  amount,
  paymentMethod,
  onPaymentMethodChange,
  txnRef,
  onTxnRefChange,
  file,
  onFileChange,
  error,
  loading,
  onClose,
  onSubmit,
}: {
  orderLabel: string;
  orderRef?: string | number | null;
  amount: string;
  paymentMethod: PaymentMethodId;
  onPaymentMethodChange: (id: PaymentMethodId) => void;
  txnRef: string;
  onTxnRefChange: (value: string) => void;
  file: File | null;
  onFileChange: (file: File | null) => void;
  error: string;
  loading: boolean;
  onClose: () => void;
  onSubmit: () => void;
}) {
  return (
    <div className="fixed inset-0 bg-[#2C302E]/40 backdrop-blur-sm z-50 flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="bg-[#FDFBF7] rounded-t-[28px] sm:rounded-[32px] max-w-md w-full max-h-[92vh] overflow-y-auto p-5 sm:p-8 border border-[#EFEBE4] shadow-2xl space-y-5 sm:space-y-6">
        <div className="flex items-center justify-between pb-3 sm:pb-4 border-b border-[#EFEBE4] sticky top-0 bg-[#FDFBF7] z-10">
          <h3 className="font-serif text-xl sm:text-2xl text-[#2C302E]">Upload Payment Proof</h3>
          <button
            type="button"
            onClick={onClose}
            className="p-2 hover:bg-[#EFEBE4] rounded-full transition-colors"
            aria-label="Close"
          >
            <X className="w-5 h-5 text-[#2C302E]" />
          </button>
        </div>

        {error ? (
          <div className="rounded-2xl bg-[#B85D43]/10 border border-[#B85D43]/20 px-4 py-3 text-xs font-bold text-[#B85D43]">
            {error}
          </div>
        ) : null}

        <div className="space-y-2">
          <p className="text-xs uppercase tracking-widest font-bold text-[#2C302E]/60">{orderLabel}</p>
          <p className="font-mono text-2xl text-[#B85D43] font-bold">
            {formatEtb(parseFloat(amount || '0'))}
          </p>
        </div>

        <PaymentMethodPicker
          value={paymentMethod}
          onChange={onPaymentMethodChange}
          orderRef={orderRef}
          compact
        />

        <div className="space-y-2">
          <label className="text-[10px] uppercase tracking-widest font-bold text-[#2C302E]/60">
            Transaction / Reference Number (Optional)
          </label>
          <input
            type="text"
            value={txnRef}
            onChange={(e) => onTxnRefChange(e.target.value)}
            placeholder={
              paymentMethod === 'telebirr' ? 'Telebirr txn id from SMS' : 'CBE FT reference'
            }
            className="w-full bg-white border border-[#EFEBE4] rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-[#D4A373]"
          />
        </div>

        <div className="relative border-2 border-dashed border-[#2C302E]/20 rounded-2xl p-5 sm:p-6 text-center hover:bg-[#EFEBE4]/40 transition-colors cursor-pointer">
          <input
            type="file"
            accept="image/*"
            className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
            onChange={(e) => onFileChange(e.target.files?.[0] ?? null)}
          />
          {file ? (
            <div className="space-y-1">
              <Check className="w-8 h-8 text-[#52796F] mx-auto" />
              <p className="font-mono text-xs text-[#2C302E] font-bold truncate">{file.name}</p>
              <p className="text-[10px] text-[#2C302E]/40">Tap to change</p>
            </div>
          ) : (
            <div className="space-y-2">
              <UploadCloud className="w-8 h-8 text-[#2C302E]/40 mx-auto" />
              <p className="text-xs font-medium text-[#2C302E]">
                Select screenshot or receipt photo
              </p>
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={onSubmit}
          disabled={!file || loading}
          className="w-full inline-flex items-center justify-center gap-2 bg-[#B85D43] text-white py-4 rounded-full font-bold text-xs uppercase tracking-widest hover:bg-[#9c4d37] transition-colors disabled:opacity-50"
        >
          {loading ? (
            <>
              <LoadingSpinner size="sm" className="text-white" />
              Uploading…
            </>
          ) : (
            'Submit for Review'
          )}
        </button>
      </div>
    </div>
  );
}
